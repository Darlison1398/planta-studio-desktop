//! Render realista por IA generativa (docs/render.md, tarefa 6.3): o frontend manda uma imagem
//! da vista 3D e o pedido em texto; o Rust lê a chave do chaveiro do sistema, chama a API do
//! Google Gemini e devolve a imagem gerada. A chave nunca volta para o frontend; o envio só
//! acontece depois da confirmação na interface.

use std::time::Duration;

use base64::Engine as _;
use serde::{Deserialize, Serialize};
use tauri::ipc::{InvokeBody, Request};
use tauri::State;

const KEYRING_SERVICE: &str = "planta-studio";
const KEYRING_ACCOUNT: &str = "gemini-api-key";
pub const GEMINI_ENDPOINT: &str = "https://generativelanguage.googleapis.com/v1beta/models";

const MAX_META_BYTES: usize = 8 * 1024;
const MAX_INPUT_BYTES: usize = 8 * 1024 * 1024;
const MAX_RESPONSE_BYTES: u64 = 40 * 1024 * 1024;
const MAX_PROMPT_CHARS: usize = 4000;
const TIMEOUT: Duration = Duration::from_secs(180);

/* ---------- Chave ---------- */

/// Onde a chave fica guardada (o chaveiro do sistema; nos testes, memória).
pub trait KeyStore: Send + Sync {
    fn get(&self) -> Result<Option<String>, String>;
    fn set(&self, key: &str) -> Result<(), String>;
    fn delete(&self) -> Result<(), String>;
}

/// Chaveiro do sistema: Secret Service (GNOME Keyring/KWallet) no Linux.
pub struct SystemKeyStore;

impl SystemKeyStore {
    fn entry() -> Result<keyring::Entry, String> {
        keyring::Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT)
            .map_err(|e| format!("Chaveiro do sistema indisponível: {e}"))
    }
}

impl KeyStore for SystemKeyStore {
    fn get(&self) -> Result<Option<String>, String> {
        match Self::entry()?.get_password() {
            Ok(key) => Ok(Some(key)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(format!("Não foi possível ler o chaveiro do sistema: {e}")),
        }
    }
    fn set(&self, key: &str) -> Result<(), String> {
        Self::entry()?
            .set_password(key)
            .map_err(|e| format!("Não foi possível gravar no chaveiro do sistema: {e}"))
    }
    fn delete(&self) -> Result<(), String> {
        match Self::entry()?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!(
                "Não foi possível apagar do chaveiro do sistema: {e}"
            )),
        }
    }
}

pub struct RenderState {
    keys: Box<dyn KeyStore>,
    endpoint: String,
}

impl RenderState {
    pub fn new(keys: Box<dyn KeyStore>, endpoint: impl Into<String>) -> Self {
        Self {
            keys,
            endpoint: endpoint.into(),
        }
    }
    pub fn system() -> Self {
        Self::new(Box::new(SystemKeyStore), GEMINI_ENDPOINT)
    }
}

/// Formato plausível de chave: só caracteres visíveis, sem espaços, tamanho razoável.
pub fn validate_key(key: &str) -> Result<&str, String> {
    let key = key.trim();
    if key.len() < 10 || key.len() > 200 || !key.chars().all(|c| c.is_ascii_graphic()) {
        return Err("Chave inválida: cole a chave da API inteira, sem espaços.".into());
    }
    Ok(key)
}

/// Nome de modelo seguro para ir na URL.
pub fn validate_model(model: &str) -> Result<&str, String> {
    let ok = !model.is_empty()
        && model.len() <= 64
        && model
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '-' | '_'));
    if ok {
        Ok(model)
    } else {
        Err("Nome de modelo inválido (use letras minúsculas, números, '.', '-' e '_').".into())
    }
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct KeyStatus {
    pub configured: bool,
}

#[tauri::command(async)]
pub fn render_key_status(state: State<'_, RenderState>) -> Result<KeyStatus, String> {
    Ok(KeyStatus {
        configured: state.keys.get()?.is_some(),
    })
}

#[tauri::command(async)]
pub fn render_key_set(state: State<'_, RenderState>, key: String) -> Result<KeyStatus, String> {
    state.keys.set(validate_key(&key)?)?;
    Ok(KeyStatus { configured: true })
}

#[tauri::command(async)]
pub fn render_key_clear(state: State<'_, RenderState>) -> Result<KeyStatus, String> {
    state.keys.delete()?;
    Ok(KeyStatus { configured: false })
}

/* ---------- Pedido ---------- */

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderMeta {
    pub prompt: String,
    pub model: String,
    /// "image/png" ou "image/jpeg".
    pub mime: String,
}

/// Corpo: [4 bytes: tamanho N do JSON, little-endian][N bytes: RenderMeta][imagem].
pub fn parse_render_body(body: &[u8]) -> Result<(RenderMeta, &[u8]), String> {
    let invalid = || "Pedido de render malformado".to_string();
    let header: [u8; 4] = body
        .get(..4)
        .and_then(|h| h.try_into().ok())
        .ok_or_else(invalid)?;
    let meta_len = u32::from_le_bytes(header) as usize;
    if meta_len > MAX_META_BYTES {
        return Err(invalid());
    }
    let meta: RenderMeta = serde_json::from_slice(body.get(4..4 + meta_len).ok_or_else(invalid)?)
        .map_err(|_| invalid())?;
    let image = &body[4 + meta_len..];
    if image.is_empty() || image.len() > MAX_INPUT_BYTES {
        return Err("Imagem vazia ou maior que 8 MB".into());
    }
    let magic_ok = match meta.mime.as_str() {
        "image/png" => image.starts_with(&[0x89, b'P', b'N', b'G']),
        "image/jpeg" => image.starts_with(&[0xFF, 0xD8, 0xFF]),
        _ => false,
    };
    if !magic_ok {
        return Err("A imagem enviada não é PNG nem JPEG".into());
    }
    let chars = meta.prompt.chars().count();
    if chars == 0 || chars > MAX_PROMPT_CHARS {
        return Err("O pedido precisa ter entre 1 e 4000 caracteres".into());
    }
    validate_model(&meta.model)?;
    Ok((meta, image))
}

/// JSON do generateContent: o texto e a imagem, pedindo imagem na resposta.
pub fn gemini_request(prompt: &str, mime: &str, image: &[u8]) -> serde_json::Value {
    let data = base64::engine::general_purpose::STANDARD.encode(image);
    serde_json::json!({
        "contents": [{
            "role": "user",
            "parts": [
                { "text": prompt },
                { "inlineData": { "mimeType": mime, "data": data } }
            ]
        }],
        "generationConfig": { "responseModalities": ["TEXT", "IMAGE"] }
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GeminiResponse {
    #[serde(default)]
    candidates: Vec<Candidate>,
    prompt_feedback: Option<PromptFeedback>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Candidate {
    content: Option<Content>,
    finish_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
struct Content {
    #[serde(default)]
    parts: Vec<Part>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Part {
    text: Option<String>,
    #[serde(alias = "inline_data")]
    inline_data: Option<InlineData>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct InlineData {
    #[serde(alias = "mime_type")]
    mime_type: String,
    data: String,
}

/// Primeira imagem da resposta (bytes PNG/JPEG). Sem imagem: explica por quê (bloqueio, texto).
pub fn parse_gemini_response(body: &[u8]) -> Result<Vec<u8>, String> {
    let response: GeminiResponse =
        serde_json::from_slice(body).map_err(|_| "Resposta inesperada do Google".to_string())?;
    if let Some(reason) = response.prompt_feedback.and_then(|f| f.block_reason) {
        return Err(format!("O Google recusou o pedido ({reason})."));
    }
    let mut texts = Vec::new();
    for candidate in &response.candidates {
        for part in candidate.content.iter().flat_map(|c| &c.parts) {
            if let Some(inline) = &part.inline_data {
                if inline.mime_type.starts_with("image/") {
                    let bytes = base64::engine::general_purpose::STANDARD
                        .decode(&inline.data)
                        .map_err(|_| "Imagem da resposta corrompida".to_string())?;
                    let is_image = bytes.starts_with(&[0x89, b'P', b'N', b'G'])
                        || bytes.starts_with(&[0xFF, 0xD8, 0xFF])
                        || bytes.starts_with(b"RIFF");
                    if !is_image {
                        return Err("A resposta não trouxe uma imagem válida".into());
                    }
                    return Ok(bytes);
                }
            }
            if let Some(text) = &part.text {
                texts.push(text.trim().to_string());
            }
        }
        if let Some(reason) = &candidate.finish_reason {
            if reason != "STOP" {
                texts.push(format!("motivo: {reason}"));
            }
        }
    }
    let detail: String = texts.join(" ").chars().take(300).collect();
    Err(if detail.is_empty() {
        "O Google não devolveu imagem.".into()
    } else {
        format!("O Google não devolveu imagem: {detail}")
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PromptFeedback {
    block_reason: Option<String>,
}

/// Mensagem para o usuário a partir de um status de erro da API.
pub fn http_error(status: u16, body: &[u8]) -> String {
    let api_message = serde_json::from_slice::<serde_json::Value>(body)
        .ok()
        .and_then(|v| v["error"]["message"].as_str().map(str::to_owned))
        .map(|m| m.chars().take(200).collect::<String>());
    let base = match status {
        400 if api_message
            .as_deref()
            .is_some_and(|m| m.to_lowercase().contains("api key")) =>
        {
            "O Google recusou a chave da API. Confira a chave salva.".to_string()
        }
        401 | 403 => "O Google recusou a chave da API (sem permissão).".to_string(),
        404 => "Modelo não encontrado no Google. Confira o nome do modelo.".to_string(),
        429 => "Limite de uso da API atingido (cota). Tente mais tarde.".to_string(),
        500..=599 => format!("O serviço do Google falhou (código {status}). Tente de novo."),
        _ => format!("O Google recusou o pedido (código {status})."),
    };
    match api_message {
        Some(m) if !base.contains("chave") => format!("{base} {m}"),
        _ => base,
    }
}

/// Chama o generateContent e devolve a imagem gerada.
pub fn call_gemini(
    endpoint: &str,
    key: &str,
    model: &str,
    prompt: &str,
    mime: &str,
    image: &[u8],
) -> Result<Vec<u8>, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(TIMEOUT))
        .http_status_as_error(false)
        .build()
        .into();
    let mut response = agent
        .post(format!(
            "{endpoint}/{}:generateContent",
            validate_model(model)?
        ))
        .header("x-goog-api-key", key)
        .header("Content-Type", "application/json")
        .send(gemini_request(prompt, mime, image).to_string())
        .map_err(|e| format!("Sem conexão com o Google: {e}"))?;
    let status = response.status().as_u16();
    let body = response
        .body_mut()
        .with_config()
        .limit(MAX_RESPONSE_BYTES)
        .read_to_vec()
        .map_err(|e| format!("Resposta do Google ilegível: {e}"))?;
    if status != 200 {
        return Err(http_error(status, &body));
    }
    parse_gemini_response(&body)
}

/// Gera a imagem realista. Devolve os bytes da imagem (PNG ou JPEG, como o Google mandar).
#[tauri::command(async)]
pub fn render_image(
    state: State<'_, RenderState>,
    request: Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("render_image espera um corpo binário".into());
    };
    let (meta, image) = parse_render_body(body)?;
    let key = state
        .keys
        .get()?
        .ok_or("Nenhuma chave da API salva. Cole a chave do Google AI Studio primeiro.")?;
    let out = call_gemini(
        &state.endpoint,
        &key,
        &meta.model,
        &meta.prompt,
        &meta.mime,
        image,
    )?;
    Ok(tauri::ipc::Response::new(out))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;
    use std::sync::Mutex;

    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 9, 9];
    const JPG: &[u8] = &[0xFF, 0xD8, 0xFF, 0xE0, 1, 2];

    #[derive(Default)]
    struct MemoryKeys(Mutex<Option<String>>);
    impl KeyStore for MemoryKeys {
        fn get(&self) -> Result<Option<String>, String> {
            Ok(self.0.lock().unwrap().clone())
        }
        fn set(&self, key: &str) -> Result<(), String> {
            *self.0.lock().unwrap() = Some(key.into());
            Ok(())
        }
        fn delete(&self) -> Result<(), String> {
            *self.0.lock().unwrap() = None;
            Ok(())
        }
    }

    fn body(meta: &str, bytes: &[u8]) -> Vec<u8> {
        let mut out = (meta.len() as u32).to_le_bytes().to_vec();
        out.extend_from_slice(meta.as_bytes());
        out.extend_from_slice(bytes);
        out
    }

    fn b64(bytes: &[u8]) -> String {
        base64::engine::general_purpose::STANDARD.encode(bytes)
    }

    #[test]
    fn chave_e_modelo_validados() {
        assert_eq!(
            validate_key("  AIzaSyA-123456789  ").unwrap(),
            "AIzaSyA-123456789"
        );
        assert!(validate_key("curta").is_err());
        assert!(validate_key("com espaço no meio 123").is_err());
        assert!(validate_model("gemini-2.5-flash-image").is_ok());
        assert!(validate_model("../outro").is_err());
        assert!(validate_model("Gemini").is_err());
        let keys = MemoryKeys::default();
        keys.set("abc").unwrap();
        keys.delete().unwrap();
        assert_eq!(keys.get().unwrap(), None);
    }

    #[test]
    fn corpo_do_pedido_conferido() {
        let ok = body(
            r#"{"prompt":"foto realista","model":"gemini-2.5-flash-image","mime":"image/jpeg"}"#,
            JPG,
        );
        let (meta, image) = parse_render_body(&ok).unwrap();
        assert_eq!(meta.prompt, "foto realista");
        assert_eq!(image, JPG);
        let wrong_mime = body(r#"{"prompt":"x","model":"m","mime":"image/png"}"#, JPG);
        assert!(parse_render_body(&wrong_mime).is_err());
        let empty_prompt = body(r#"{"prompt":"","model":"m","mime":"image/jpeg"}"#, JPG);
        assert!(parse_render_body(&empty_prompt).is_err());
        let bad_model = body(r#"{"prompt":"x","model":"a/b","mime":"image/jpeg"}"#, JPG);
        assert!(parse_render_body(&bad_model).is_err());
        assert!(parse_render_body(&[1]).is_err());
    }

    #[test]
    fn pedido_e_resposta_do_gemini() {
        let req = gemini_request("p", "image/jpeg", JPG);
        assert_eq!(req["contents"][0]["parts"][0]["text"], "p");
        assert_eq!(
            req["contents"][0]["parts"][1]["inlineData"]["data"],
            b64(JPG)
        );
        let ok = format!(
            r#"{{"candidates":[{{"content":{{"parts":[{{"text":"Aqui está"}},{{"inlineData":{{"mimeType":"image/png","data":"{}"}}}}]}},"finishReason":"STOP"}}]}}"#,
            b64(PNG)
        );
        assert_eq!(parse_gemini_response(ok.as_bytes()).unwrap(), PNG);
        let blocked = r#"{"promptFeedback":{"blockReason":"SAFETY"}}"#;
        assert!(parse_gemini_response(blocked.as_bytes())
            .unwrap_err()
            .contains("SAFETY"));
        let text_only = r#"{"candidates":[{"content":{"parts":[{"text":"Não consigo"}]},"finishReason":"STOP"}]}"#;
        assert!(parse_gemini_response(text_only.as_bytes())
            .unwrap_err()
            .contains("Não consigo"));
        let not_image = format!(
            r#"{{"candidates":[{{"content":{{"parts":[{{"inlineData":{{"mimeType":"image/png","data":"{}"}}}}]}}}}]}}"#,
            b64(b"texto")
        );
        assert!(parse_gemini_response(not_image.as_bytes()).is_err());
    }

    #[test]
    fn erros_da_api_em_portugues() {
        let bad_key = br#"{"error":{"code":400,"message":"API key not valid. Please pass a valid API key."}}"#;
        assert!(http_error(400, bad_key).contains("recusou a chave"));
        assert!(http_error(429, b"").contains("cota"));
        assert!(http_error(404, b"").contains("Modelo não encontrado"));
        assert!(http_error(503, b"").contains("503"));
    }

    /// Servidor HTTP de uma requisição: confere cabeçalho e caminho e responde `reply`.
    fn one_shot(status: u16, reply: String) -> (String, std::thread::JoinHandle<(String, String)>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let handle = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut request_line = String::new();
            reader.read_line(&mut request_line).unwrap();
            let mut headers = String::new();
            let mut length = 0usize;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if line == "\r\n" {
                    break;
                }
                if let Some(v) = line.to_lowercase().strip_prefix("content-length:") {
                    length = v.trim().parse().unwrap();
                }
                headers.push_str(&line);
            }
            let mut sent = vec![0; length];
            reader.read_exact(&mut sent).unwrap();
            let response = format!(
                "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}",
                reply.len()
            );
            stream.write_all(response.as_bytes()).unwrap();
            (request_line, headers)
        });
        (format!("http://127.0.0.1:{port}/v1beta/models"), handle)
    }

    #[test]
    fn chama_o_gemini_com_a_chave_no_cabecalho() {
        let reply = format!(
            r#"{{"candidates":[{{"content":{{"parts":[{{"inlineData":{{"mimeType":"image/png","data":"{}"}}}}]}}}}]}}"#,
            b64(PNG)
        );
        let (endpoint, server) = one_shot(200, reply);
        let out = call_gemini(
            &endpoint,
            "CHAVE-123456",
            "gemini-x",
            "p",
            "image/jpeg",
            JPG,
        )
        .unwrap();
        assert_eq!(out, PNG);
        let (line, headers) = server.join().unwrap();
        assert!(line.starts_with("POST /v1beta/models/gemini-x:generateContent "));
        assert!(headers
            .to_lowercase()
            .contains("x-goog-api-key: chave-123456"));
    }

    #[test]
    fn erro_http_vira_mensagem() {
        let (endpoint, server) = one_shot(
            429,
            r#"{"error":{"code":429,"message":"Quota exceeded"}}"#.into(),
        );
        let err = call_gemini(&endpoint, "CHAVE-123456", "m", "p", "image/jpeg", JPG).unwrap_err();
        assert!(err.contains("cota"), "{err}");
        server.join().unwrap();
    }
}

#[cfg(test)]
mod system_keyring {
    /// Chaveiro de verdade (Secret Service), numa entrada só de teste. `cargo test -- --ignored`.
    #[test]
    #[ignore = "usa o chaveiro do sistema"]
    fn grava_le_e_apaga_no_chaveiro() {
        let entry = keyring::Entry::new("planta-studio-teste", "chave-de-teste").unwrap();
        entry.set_password("valor-123").unwrap();
        assert_eq!(entry.get_password().unwrap(), "valor-123");
        entry.delete_credential().unwrap();
        assert!(matches!(entry.get_password(), Err(keyring::Error::NoEntry)));
    }
}
