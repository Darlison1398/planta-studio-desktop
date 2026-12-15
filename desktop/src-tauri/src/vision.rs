//! Serviço local de visão (docs/vision.md). O Rust inicia `python -m planta_vision` do ambiente
//! do projeto (comando fixo: nada vem do frontend), com um token novo por execução passado por
//! variável de ambiente. O serviço escuta só em 127.0.0.1 numa porta que ele mesmo escolhe e
//! anuncia no stdout. O frontend fala só com o Rust: o token nunca sai daqui.

use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::State;

const READY_PREFIX: &str = "PLANTA_VISION_READY port=";
const SERVICE_NAME: &str = "planta-vision";
const START_TIMEOUT: Duration = Duration::from_secs(30);
const HEALTH_TIMEOUT: Duration = Duration::from_secs(5);
const STDERR_LINES: usize = 40;
const MAX_FIELD_LEN: usize = 64;

/// Como iniciar o serviço. Em produção, sempre `default_launch()`; os testes trocam por um falso.
#[derive(Debug, Clone)]
pub struct Launch {
    pub program: PathBuf,
    pub args: Vec<String>,
    pub dir: PathBuf,
    pub start_timeout: Duration,
}

/// services/vision/.venv/bin/python -m planta_vision (caminho fixo na compilação).
pub fn default_launch() -> Launch {
    let dir = PathBuf::from(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../services/vision"
    ));
    Launch {
        program: dir.join(".venv/bin/python"),
        args: vec!["-m".into(), "planta_vision".into()],
        dir,
        start_timeout: START_TIMEOUT,
    }
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum VisionStatus {
    /// Ambiente do serviço não criado (npm run vision:setup).
    NotInstalled,
    Stopped,
    Ready {
        version: String,
        opencv: String,
        /// Modelo LaMa instalado (npm run vision:setup-lama).
        lama: bool,
    },
    Error {
        message: String,
    },
}

#[derive(Debug, Deserialize)]
struct Health {
    status: String,
    service: String,
    version: String,
    opencv: String,
    /// Serviços antigos não mandam o campo.
    #[serde(default)]
    lama: bool,
}

struct Running {
    child: Child,
    /// Mantido aberto: quando fecha (app saiu), o serviço termina.
    _stdin: ChildStdin,
    port: u16,
    token: String,
    version: String,
    opencv: String,
    lama: bool,
    stderr: Arc<Mutex<VecDeque<String>>>,
}

impl Drop for Running {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[derive(Default)]
struct Inner {
    running: Option<Running>,
    last_error: Option<String>,
}

pub struct VisionState {
    launch: Launch,
    inner: Mutex<Inner>,
}

impl VisionState {
    pub fn new(launch: Launch) -> Self {
        Self {
            launch,
            inner: Mutex::new(Inner::default()),
        }
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn status(&self) -> VisionStatus {
        let mut inner = self.lock();
        if let Some(running) = inner.running.as_mut() {
            match running.child.try_wait() {
                Ok(None) => {
                    return VisionStatus::Ready {
                        version: running.version.clone(),
                        opencv: running.opencv.clone(),
                        lama: running.lama,
                    }
                }
                _ => {
                    let message = with_stderr("O serviço de visão parou", &running.stderr);
                    inner.running = None;
                    inner.last_error = Some(message);
                }
            }
        }
        if let Some(message) = &inner.last_error {
            return VisionStatus::Error {
                message: message.clone(),
            };
        }
        if self.launch.program.is_file() {
            VisionStatus::Stopped
        } else {
            VisionStatus::NotInstalled
        }
    }

    /// Inicia (se ainda não estiver rodando) e confere a saúde. Idempotente.
    pub fn start(&self) -> VisionStatus {
        if matches!(self.status(), VisionStatus::Ready { .. }) {
            return self.status();
        }
        if !self.launch.program.is_file() {
            return VisionStatus::NotInstalled;
        }
        let result = spawn(&self.launch);
        let mut inner = self.lock();
        match result {
            Ok(running) => {
                inner.last_error = None;
                inner.running = Some(running);
            }
            Err(message) => {
                inner.running = None;
                inner.last_error = Some(message);
            }
        }
        drop(inner);
        self.status()
    }

    pub fn stop(&self) -> VisionStatus {
        let mut inner = self.lock();
        inner.running = None; // Drop mata o processo
        inner.last_error = None;
        drop(inner);
        self.status()
    }

    /// Endereço e token do serviço rodando.
    pub fn endpoint(&self) -> Option<(u16, String)> {
        let inner = self.lock();
        inner.running.as_ref().map(|r| (r.port, r.token.clone()))
    }
}

/// Token de 32 bytes aleatórios do sistema, em hexadecimal.
fn new_token() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    std::fs::File::open("/dev/urandom")
        .and_then(|mut f| f.read_exact(&mut bytes))
        .map_err(|e| format!("Sem fonte de aleatoriedade para o token: {e}"))?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}

fn with_stderr(message: &str, stderr: &Mutex<VecDeque<String>>) -> String {
    let lines = stderr.lock().unwrap_or_else(|e| e.into_inner());
    let tail: Vec<&str> = lines
        .iter()
        .rev()
        .take(6)
        .rev()
        .map(String::as_str)
        .collect();
    if tail.is_empty() {
        message.to_string()
    } else {
        format!("{message}: {}", tail.join(" | "))
    }
}

fn spawn(launch: &Launch) -> Result<Running, String> {
    let token = new_token()?;
    let mut child = Command::new(&launch.program)
        .args(&launch.args)
        .current_dir(&launch.dir)
        .env("PLANTA_VISION_TOKEN", &token)
        .env("PYTHONUNBUFFERED", "1")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Não foi possível iniciar o serviço de visão: {e}"))?;
    let stdin = child.stdin.take().ok_or("stdin do serviço indisponível")?;
    let stdout = child
        .stdout
        .take()
        .ok_or("stdout do serviço indisponível")?;
    let stderr_pipe = child
        .stderr
        .take()
        .ok_or("stderr do serviço indisponível")?;

    let stderr = Arc::new(Mutex::new(VecDeque::new()));
    let sink = Arc::clone(&stderr);
    thread::spawn(move || {
        for line in BufReader::new(stderr_pipe).lines().map_while(Result::ok) {
            let mut lines = sink.lock().unwrap_or_else(|e| e.into_inner());
            if lines.len() == STDERR_LINES {
                lines.pop_front();
            }
            lines.push_back(line);
        }
    });

    let (tx, rx) = mpsc::channel::<u16>();
    thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if let Some(port) = line
                .strip_prefix(READY_PREFIX)
                .and_then(|p| p.trim().parse::<u16>().ok())
            {
                let _ = tx.send(port);
            }
        }
    });

    let mut running = Running {
        child,
        _stdin: stdin,
        port: 0,
        token,
        version: String::new(),
        opencv: String::new(),
        lama: false,
        stderr,
    };
    running.port = match rx.recv_timeout(launch.start_timeout) {
        Ok(port) if port > 0 => port,
        Ok(_) => return Err("O serviço anunciou uma porta inválida".into()),
        Err(mpsc::RecvTimeoutError::Timeout) => {
            return Err(with_stderr(
                "O serviço de visão demorou demais para iniciar",
                &running.stderr,
            ))
        }
        Err(mpsc::RecvTimeoutError::Disconnected) => {
            // stdout fechou: o processo saiu. Dá tempo ao leitor do stderr.
            let _ = running.child.wait();
            thread::sleep(Duration::from_millis(100));
            return Err(with_stderr(
                "O serviço de visão não iniciou",
                &running.stderr,
            ));
        }
    };
    let health =
        check_health(running.port, &running.token).map_err(|e| with_stderr(&e, &running.stderr))?;
    running.version = health.version;
    running.opencv = health.opencv;
    running.lama = health.lama;
    Ok(running)
}

fn check_health(port: u16, token: &str) -> Result<Health, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(HEALTH_TIMEOUT))
        .build()
        .into();
    let body = agent
        .get(format!("http://127.0.0.1:{port}/health"))
        .header("Authorization", format!("Bearer {token}"))
        .call()
        .map_err(|e| format!("O serviço de visão não respondeu: {e}"))?
        .body_mut()
        .with_config()
        .limit(16 * 1024)
        .read_to_string()
        .map_err(|e| format!("Resposta do serviço ilegível: {e}"))?;
    parse_health(&body)
}

/// Valida a resposta de /health (formato e tamanhos).
fn parse_health(body: &str) -> Result<Health, String> {
    let health: Health = serde_json::from_str(body)
        .map_err(|_| "Resposta inesperada do serviço de visão".to_string())?;
    let ok = health.status == "ok"
        && health.service == SERVICE_NAME
        && [&health.version, &health.opencv].iter().all(|s| {
            !s.is_empty() && s.len() <= MAX_FIELD_LEN && s.chars().all(|c| !c.is_control())
        });
    if ok {
        Ok(health)
    } else {
        Err("Resposta inesperada do serviço de visão".into())
    }
}

/* ---------- Detecção de paredes (tarefa 5.2) ---------- */

const DETECT_TIMEOUT: Duration = Duration::from_secs(120);
const MAX_RESPONSE_BYTES: u64 = 4 * 1024 * 1024;
const MAX_SEGMENTS: usize = 5000;
const MAX_IMAGE_SIDE: u32 = 100_000;

#[derive(Debug, Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DetectParams {
    pub sensitivity: f64,
    pub orthogonal: bool,
    pub join_gaps: bool,
    /// Faixa de espessura das paredes em px (calculada pelo app a partir da escala).
    #[serde(default)]
    pub min_thickness_px: Option<f64>,
    #[serde(default)]
    pub max_thickness_px: Option<f64>,
    /// Região analisada, em px da imagem.
    #[serde(default)]
    pub region: Option<Region>,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq)]
pub struct Region {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
pub struct Segment {
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
    pub thickness: f64,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WallDetection {
    pub width: u32,
    pub height: u32,
    pub wall_thickness_px: f64,
    pub segments: Vec<Segment>,
    pub elapsed_ms: u64,
}

impl DetectParams {
    fn validate(&self) -> Result<(), String> {
        if !(0.0..=1.0).contains(&self.sensitivity) {
            return Err("Sensibilidade fora de 0…1".into());
        }
        let ok = |v: Option<f64>, max: f64| v.is_none_or(|v| v.is_finite() && v > 0.0 && v <= max);
        if !ok(self.min_thickness_px, 500.0) || !ok(self.max_thickness_px, 1000.0) {
            return Err("Espessura fora dos limites".into());
        }
        if let (Some(lo), Some(hi)) = (self.min_thickness_px, self.max_thickness_px) {
            if lo > hi {
                return Err("Espessura mínima maior que a máxima".into());
            }
        }
        if let Some(r) = self.region {
            let fits = |a: u32, b: u32| a.checked_add(b).is_some_and(|end| end <= MAX_IMAGE_SIDE);
            if r.width == 0 || r.height == 0 || !fits(r.x, r.width) || !fits(r.y, r.height) {
                return Err("Região inválida".into());
            }
        }
        Ok(())
    }

    fn query(&self) -> String {
        let mut q = format!(
            "sensitivity={}&orthogonal={}&join_gaps={}",
            self.sensitivity, self.orthogonal, self.join_gaps
        );
        if let Some(v) = self.min_thickness_px {
            q.push_str(&format!("&min_thickness_px={v}"));
        }
        if let Some(v) = self.max_thickness_px {
            q.push_str(&format!("&max_thickness_px={v}"));
        }
        if let Some(r) = self.region {
            q.push_str(&format!(
                "&roi_x={}&roi_y={}&roi_w={}&roi_h={}",
                r.x, r.y, r.width, r.height
            ));
        }
        q
    }
}

/// Valida a resposta do serviço: tamanhos, quantidade e coordenadas finitas dentro da imagem.
pub fn parse_detection(body: &str) -> Result<WallDetection, String> {
    let bad = || "Resposta inesperada do serviço de visão".to_string();
    let det: WallDetection = serde_json::from_str(body).map_err(|_| bad())?;
    let (w, h) = (f64::from(det.width), f64::from(det.height));
    let sane = det.width > 0
        && det.height > 0
        && det.width <= MAX_IMAGE_SIDE
        && det.height <= MAX_IMAGE_SIDE
        && det.segments.len() <= MAX_SEGMENTS
        && det.wall_thickness_px.is_finite()
        && det.wall_thickness_px >= 0.0
        && det.segments.iter().all(|s| {
            let xs_ok = [s.x1, s.x2]
                .iter()
                .all(|x| x.is_finite() && (-0.1 * w..=1.1 * w).contains(x));
            let ys_ok = [s.y1, s.y2]
                .iter()
                .all(|y| y.is_finite() && (-0.1 * h..=1.1 * h).contains(y));
            xs_ok
                && ys_ok
                && s.thickness.is_finite()
                && s.thickness > 0.0
                && s.thickness <= w.max(h)
        });
    if sane {
        Ok(det)
    } else {
        Err(bad())
    }
}

fn post_detect(
    port: u16,
    token: &str,
    params: &DetectParams,
    image: &[u8],
) -> Result<WallDetection, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(DETECT_TIMEOUT))
        .http_status_as_error(false)
        .build()
        .into();
    let mut response = agent
        .post(format!(
            "http://127.0.0.1:{port}/walls/detect?{}",
            params.query()
        ))
        .header("Authorization", format!("Bearer {token}"))
        .header("Content-Type", "application/octet-stream")
        .send(image)
        .map_err(|e| format!("O serviço de visão não respondeu: {e}"))?;
    let status = response.status().as_u16();
    let body = response
        .body_mut()
        .with_config()
        .limit(MAX_RESPONSE_BYTES)
        .read_to_string()
        .map_err(|e| format!("Resposta do serviço ilegível: {e}"))?;
    if status != 200 {
        // FastAPI: {"detail": "..."}; mostra a mensagem se for curta e legível.
        let detail = serde_json::from_str::<serde_json::Value>(&body)
            .ok()
            .and_then(|v| v.get("detail").and_then(|d| d.as_str()).map(str::to_owned))
            .filter(|d| d.len() <= 200);
        return Err(
            detail.unwrap_or_else(|| format!("O serviço de visão recusou a imagem ({status})"))
        );
    }
    parse_detection(&body)
}

/// Detecta paredes numa imagem do projeto. O Rust lê os bytes do armazenamento (não vêm do
/// frontend), envia ao serviço e valida a resposta.
#[tauri::command(async)]
pub fn vision_detect_walls(
    vision: State<'_, VisionState>,
    store: State<'_, crate::commands::StoreState>,
    project_id: String,
    asset_id: String,
    params: DetectParams,
) -> Result<WallDetection, String> {
    params.validate()?;
    let (port, token) = vision
        .endpoint()
        .ok_or("O serviço de visão não está rodando")?;
    let image = store
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .read_asset(&project_id, &asset_id)
        .map_err(|e| e.to_string())?;
    post_detect(port, &token, &params, &image)
}

/* ---------- Remover objetos (tarefa 6.1) ---------- */

const MAX_STROKES: usize = 500;
const MAX_STROKE_POINTS: usize = 20_000;
const MAX_BRUSH_RADIUS_PX: f64 = 1000.0;
const MAX_INPAINT_RESPONSE_BYTES: u64 = 200 * 1024 * 1024;

/// Motor da remoção: OpenCV (rápido, sem modelo) ou LaMa (modelo opcional).
#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum InpaintEngine {
    Opencv,
    Lama,
}

impl InpaintEngine {
    fn as_str(self) -> &'static str {
        match self {
            Self::Opencv => "opencv",
            Self::Lama => "lama",
        }
    }
}

/// O LaMa no processador leva segundos por área; muitas áreas grandes podem passar de minutos.
const INPAINT_TIMEOUT: Duration = Duration::from_secs(600);

/// Pincelada em pixels da imagem.
#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Stroke {
    pub points: Vec<[f64; 2]>,
    pub radius: f64,
}

fn validate_strokes(strokes: &[Stroke], width: u32, height: u32) -> Result<(), String> {
    if strokes.is_empty() || strokes.len() > MAX_STROKES {
        return Err("Pinte a área a remover (até 500 pinceladas)".into());
    }
    let total: usize = strokes.iter().map(|s| s.points.len()).sum();
    if total > MAX_STROKE_POINTS {
        return Err("Pinceladas com pontos demais".into());
    }
    let (w, h) = (f64::from(width), f64::from(height));
    let ok = strokes.iter().all(|s| {
        !s.points.is_empty()
            && s.radius.is_finite()
            && s.radius > 0.0
            && s.radius <= MAX_BRUSH_RADIUS_PX
            && s.points.iter().all(|[x, y]| {
                x.is_finite()
                    && y.is_finite()
                    && (-w..=2.0 * w).contains(x)
                    && (-h..=2.0 * h).contains(y)
            })
    });
    if ok {
        Ok(())
    } else {
        Err("Pinceladas inválidas".into())
    }
}

/// Largura e altura do PNG pelo cabeçalho (IHDR), sem decodificar.
fn png_dimensions(bytes: &[u8]) -> Option<(u32, u32)> {
    let signature = [0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
    if bytes.len() < 24 || bytes[..8] != signature || &bytes[12..16] != b"IHDR" {
        return None;
    }
    let read =
        |at: usize| -> Option<u32> { Some(u32::from_be_bytes(bytes[at..at + 4].try_into().ok()?)) };
    Some((read(16)?, read(20)?))
}

fn post_inpaint(
    port: u16,
    token: &str,
    engine: InpaintEngine,
    strokes: &[Stroke],
    image: &[u8],
) -> Result<Vec<u8>, String> {
    let meta = serde_json::to_vec(&serde_json::json!({ "strokes": strokes }))
        .map_err(|e| format!("Falha ao preparar as pinceladas: {e}"))?;
    let len = u32::try_from(meta.len()).map_err(|_| "Pinceladas grandes demais".to_string())?;
    let mut body = Vec::with_capacity(4 + meta.len() + image.len());
    body.extend_from_slice(&len.to_le_bytes());
    body.extend_from_slice(&meta);
    body.extend_from_slice(image);
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(INPAINT_TIMEOUT))
        .http_status_as_error(false)
        .build()
        .into();
    let mut response = agent
        .post(format!(
            "http://127.0.0.1:{port}/image/inpaint?engine={}",
            engine.as_str()
        ))
        .header("Authorization", format!("Bearer {token}"))
        .header("Content-Type", "application/octet-stream")
        .send(&body[..])
        .map_err(|e| format!("O serviço de visão não respondeu: {e}"))?;
    let status = response.status().as_u16();
    let bytes = response
        .body_mut()
        .with_config()
        .limit(MAX_INPAINT_RESPONSE_BYTES)
        .read_to_vec()
        .map_err(|e| format!("Resposta do serviço ilegível: {e}"))?;
    if status != 200 {
        let detail = serde_json::from_slice::<serde_json::Value>(&bytes)
            .ok()
            .and_then(|v| v.get("detail").and_then(|d| d.as_str()).map(str::to_owned))
            .filter(|d| d.len() <= 200);
        return Err(
            detail.unwrap_or_else(|| format!("O serviço de visão recusou a imagem ({status})"))
        );
    }
    Ok(bytes)
}

/// A resposta precisa ser um PNG do mesmo tamanho da original.
fn check_inpainted(bytes: &[u8], width: u32, height: u32) -> Result<(), String> {
    match png_dimensions(bytes) {
        Some(dims) if dims == (width, height) => Ok(()),
        _ => Err("Resposta inesperada do serviço de visão".into()),
    }
}

/// Reconstrói a área pintada de uma imagem do projeto. Devolve o PNG novo (bytes crus); a
/// original não muda. O frontend guarda o resultado como uma imagem nova do projeto.
#[tauri::command(async)]
pub fn vision_remove_objects(
    vision: State<'_, VisionState>,
    store: State<'_, crate::commands::StoreState>,
    project_id: String,
    asset_id: String,
    strokes: Vec<Stroke>,
    engine: InpaintEngine,
) -> Result<tauri::ipc::Response, String> {
    let (port, token) = vision
        .endpoint()
        .ok_or("O serviço de visão não está rodando")?;
    let (info, image) = {
        let store = store.lock().unwrap_or_else(|e| e.into_inner());
        let info = store
            .list_assets(&project_id)
            .map_err(|e| e.to_string())?
            .into_iter()
            .find(|a| a.id == asset_id)
            .ok_or("Imagem não encontrada no projeto")?;
        let image = store
            .read_asset(&project_id, &asset_id)
            .map_err(|e| e.to_string())?;
        (info, image)
    };
    let width = u32::try_from(info.width_px).map_err(|_| "Imagem inválida".to_string())?;
    let height = u32::try_from(info.height_px).map_err(|_| "Imagem inválida".to_string())?;
    validate_strokes(&strokes, width, height)?;
    let png = post_inpaint(port, &token, engine, &strokes, &image)?;
    check_inpainted(&png, width, height)?;
    Ok(tauri::ipc::Response::new(png))
}

#[tauri::command(async)]
pub fn vision_status(state: State<'_, VisionState>) -> VisionStatus {
    state.status()
}

#[tauri::command(async)]
pub fn vision_start(state: State<'_, VisionState>) -> VisionStatus {
    state.start()
}

#[tauri::command(async)]
pub fn vision_stop(state: State<'_, VisionState>) -> VisionStatus {
    state.stop()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Serviço falso (só biblioteca padrão do Python): anuncia a porta e responde /health
    /// conferindo o token, como o verdadeiro.
    const FAKE: &str = r#"
import http.server, json, os, socket, sys, threading
mode = sys.argv[1]
token = os.environ.pop("PLANTA_VISION_TOKEN")
if mode == "crash":
    print("ModuleNotFoundError: No module named 'cv2'", file=sys.stderr, flush=True)
    sys.exit(1)
if mode == "slow":
    import time; time.sleep(30)
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.headers.get("Authorization") != "Bearer " + token:
            self.send_response(401); self.end_headers(); return
        service = "outro" if mode == "wrong" else "planta-vision"
        body = json.dumps({"status": "ok", "service": service, "version": "0.1.0", "opencv": "4.10.0"}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
srv = http.server.HTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=lambda: (sys.stdin.read(), os._exit(0)), daemon=True).start()
print("PLANTA_VISION_READY port=%d" % srv.server_address[1], flush=True)
srv.serve_forever()
"#;

    fn fake(mode: &str, dir: &tempfile::TempDir) -> VisionState {
        let script = dir.path().join("fake.py");
        std::fs::write(&script, FAKE).unwrap();
        VisionState::new(Launch {
            program: PathBuf::from("/usr/bin/python3"),
            args: vec![script.to_string_lossy().into_owned(), mode.into()],
            dir: dir.path().to_path_buf(),
            start_timeout: Duration::from_secs(3),
        })
    }

    #[test]
    fn inicia_confere_a_saude_e_para() {
        let dir = tempfile::tempdir().unwrap();
        let state = fake("ok", &dir);
        assert_eq!(state.status(), VisionStatus::Stopped);
        let ready = VisionStatus::Ready {
            version: "0.1.0".into(),
            opencv: "4.10.0".into(),
            lama: false,
        };
        assert_eq!(state.start(), ready);
        assert_eq!(
            state.start(),
            ready,
            "iniciar de novo não cria outro processo"
        );
        let (port, token) = state.endpoint().unwrap();
        assert!(port > 0 && token.len() == 64);
        assert_eq!(state.stop(), VisionStatus::Stopped);
        assert!(state.endpoint().is_none());
    }

    #[test]
    fn falhas_viram_erro_com_o_stderr() {
        let dir = tempfile::tempdir().unwrap();
        let VisionStatus::Error { message } = fake("crash", &dir).start() else {
            panic!("esperava erro");
        };
        assert!(message.contains("No module named 'cv2'"), "{message}");
        let VisionStatus::Error { message } = fake("slow", &dir).start() else {
            panic!("esperava erro");
        };
        assert!(message.contains("demorou"), "{message}");
        assert!(matches!(
            fake("wrong", &dir).start(),
            VisionStatus::Error { .. }
        ));
    }

    #[test]
    fn sem_ambiente_nao_instalado() {
        let state = VisionState::new(Launch {
            program: PathBuf::from("/nao/existe/python"),
            args: vec![],
            dir: PathBuf::from("/"),
            start_timeout: Duration::from_secs(1),
        });
        assert_eq!(state.status(), VisionStatus::NotInstalled);
        assert_eq!(state.start(), VisionStatus::NotInstalled);
    }

    /// Contra o serviço real (exige `npm run vision:setup`): `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn servico_real() {
        let state = VisionState::new(default_launch());
        assert!(
            matches!(state.start(), VisionStatus::Ready { .. }),
            "{:?}",
            state.status()
        );
        assert_eq!(state.stop(), VisionStatus::Stopped);
    }

    #[test]
    fn valida_deteccao() {
        let ok = r#"{"width":100,"height":50,"wallThicknessPx":4,"elapsedMs":3,
            "segments":[{"x1":1,"y1":2,"x2":90,"y2":2,"thickness":4}]}"#;
        assert_eq!(parse_detection(ok).unwrap().segments.len(), 1);
        let outside = ok.replace("\"x2\":90", "\"x2\":900");
        assert!(parse_detection(&outside).is_err());
        let zero = ok.replace("\"thickness\":4}", "\"thickness\":0}");
        assert!(parse_detection(&zero).is_err());
        assert!(parse_detection(&ok.replace("\"width\":100", "\"width\":0")).is_err());
        assert!(parse_detection("[]").is_err());
        let good = DetectParams {
            sensitivity: 0.5,
            orthogonal: true,
            join_gaps: true,
            min_thickness_px: Some(8.0),
            max_thickness_px: Some(30.0),
            region: Some(Region {
                x: 10,
                y: 20,
                width: 300,
                height: 200,
            }),
        };
        assert!(good.validate().is_ok());
        assert_eq!(
            good.query(),
            "sensitivity=0.5&orthogonal=true&join_gaps=true&min_thickness_px=8&max_thickness_px=30\
             &roi_x=10&roi_y=20&roi_w=300&roi_h=200"
        );
        let bad = [
            DetectParams {
                sensitivity: 2.0,
                ..good
            },
            DetectParams {
                min_thickness_px: Some(40.0),
                ..good
            },
            DetectParams {
                max_thickness_px: Some(f64::NAN),
                ..good
            },
            DetectParams {
                region: Some(Region {
                    x: u32::MAX,
                    y: 0,
                    width: 5,
                    height: 5,
                }),
                ..good
            },
            DetectParams {
                region: Some(Region {
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 5,
                }),
                ..good
            },
        ];
        assert!(bad.iter().all(|p| p.validate().is_err()));
    }

    /// Detecção pelo serviço real (exige `npm run vision:setup`): `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn deteccao_real() {
        let state = VisionState::new(default_launch());
        assert!(matches!(state.start(), VisionStatus::Ready { .. }));
        let (port, token) = state.endpoint().unwrap();
        let png = std::fs::read(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../e2e/fixtures/planta.png"
        ))
        .unwrap();
        let params = DetectParams {
            sensitivity: 0.5,
            orthogonal: true,
            join_gaps: true,
            min_thickness_px: Some(4.0),
            max_thickness_px: Some(40.0),
            region: Some(Region {
                x: 0,
                y: 0,
                width: 600,
                height: 400,
            }),
        };
        let det = post_detect(port, &token, &params, &png).unwrap();
        assert_eq!((det.width, det.height), (600, 400));
        assert!(!det.segments.is_empty());
        let err = post_detect(port, &token, &params, b"nada").unwrap_err();
        assert!(err.contains("Formato"), "{err}");
        state.stop();
    }

    fn stroke(points: Vec<[f64; 2]>, radius: f64) -> Stroke {
        Stroke { points, radius }
    }

    #[test]
    fn valida_pinceladas() {
        let ok = stroke(vec![[10.0, 10.0], [50.0, 20.0]], 5.0);
        assert!(validate_strokes(std::slice::from_ref(&ok), 100, 100).is_ok());
        assert!(validate_strokes(&[], 100, 100).is_err());
        for bad in [
            stroke(vec![], 5.0),
            stroke(vec![[10.0, 10.0]], 0.0),
            stroke(vec![[10.0, 10.0]], f64::NAN),
            stroke(vec![[10.0, 10.0]], 2000.0),
            stroke(vec![[f64::INFINITY, 10.0]], 5.0),
            stroke(vec![[500.0, 10.0]], 5.0),
        ] {
            assert!(
                validate_strokes(std::slice::from_ref(&bad), 100, 100).is_err(),
                "{bad:?}"
            );
        }
        let many = vec![ok.clone(); MAX_STROKES + 1];
        assert!(validate_strokes(&many, 100, 100).is_err());
        let long = stroke(vec![[1.0, 1.0]; MAX_STROKE_POINTS + 1], 5.0);
        assert!(validate_strokes(&[long], 100, 100).is_err());
    }

    #[test]
    fn confere_o_png_devolvido() {
        let png = std::fs::read(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../e2e/fixtures/planta.png"
        ))
        .unwrap();
        assert_eq!(png_dimensions(&png), Some((600, 400)));
        assert!(check_inpainted(&png, 600, 400).is_ok());
        assert!(check_inpainted(&png, 600, 401).is_err());
        assert!(check_inpainted(b"nada", 600, 400).is_err());
        assert!(check_inpainted(
            &[0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
            1,
            1
        )
        .is_err());
    }

    /// Remoção pelo serviço real (exige `npm run vision:setup`): `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn remocao_real() {
        let state = VisionState::new(default_launch());
        assert!(matches!(state.start(), VisionStatus::Ready { .. }));
        let (port, token) = state.endpoint().unwrap();
        let png = std::fs::read(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../e2e/fixtures/planta.png"
        ))
        .unwrap();
        let out = post_inpaint(
            port,
            &token,
            InpaintEngine::Opencv,
            &[stroke(vec![[300.0, 200.0]], 20.0)],
            &png,
        )
        .unwrap();
        assert!(check_inpainted(&out, 600, 400).is_ok());
        let err = post_inpaint(
            port,
            &token,
            InpaintEngine::Opencv,
            &[stroke(vec![[300.0, 200.0]], 20.0)],
            b"nada",
        )
        .unwrap_err();
        assert!(err.contains("Formato"), "{err}");
        // Com o modelo instalado, o LaMa devolve um PNG do mesmo tamanho; sem ele, é recusado com
        // a instrução de instalação.
        if matches!(state.status(), VisionStatus::Ready { lama: true, .. }) {
            let out = post_inpaint(
                port,
                &token,
                InpaintEngine::Lama,
                &[stroke(vec![[300.0, 200.0]], 20.0)],
                &png,
            )
            .unwrap();
            assert!(check_inpainted(&out, 600, 400).is_ok());
        } else {
            let err = post_inpaint(
                port,
                &token,
                InpaintEngine::Lama,
                &[stroke(vec![[300.0, 200.0]], 20.0)],
                &png,
            )
            .unwrap_err();
            assert!(err.contains("setup-lama"), "{err}");
        }
        state.stop();
    }

    #[test]
    fn motor_da_remocao() {
        let engine: InpaintEngine = serde_json::from_str(r#""lama""#).unwrap();
        assert_eq!(engine, InpaintEngine::Lama);
        assert!(serde_json::from_str::<InpaintEngine>(r#""outro""#).is_err());
        let health = parse_health(
            r#"{"status":"ok","service":"planta-vision","version":"1","opencv":"4","lama":true}"#,
        )
        .unwrap();
        assert!(health.lama);
    }

    #[test]
    fn valida_health() {
        assert!(parse_health(
            r#"{"status":"ok","service":"planta-vision","version":"1","opencv":"4"}"#
        )
        .is_ok());
        assert!(parse_health(
            r#"{"status":"ok","service":"planta-vision","version":"","opencv":"4"}"#
        )
        .is_err());
        assert!(parse_health("nada").is_err());
        let long = "x".repeat(65);
        let body = format!(
            r#"{{"status":"ok","service":"planta-vision","version":"{long}","opencv":"4"}}"#
        );
        assert!(parse_health(&body).is_err());
    }
}
