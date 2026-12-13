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
}

struct Running {
    child: Child,
    /// Mantido aberto: quando fecha (app saiu), o serviço termina.
    _stdin: ChildStdin,
    port: u16,
    token: String,
    version: String,
    opencv: String,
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

    /// Endereço e token do serviço rodando (para as próximas tarefas: detecção).
    #[allow(dead_code)]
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
