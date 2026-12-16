//! Exportar imagem (docs/export.md): o Rust abre o diálogo nativo "Salvar como" e grava os bytes
//! onde o usuário escolheu. O caminho nunca vem do frontend; só PNG/JPEG/PDF, conferidos pelos
//! primeiros bytes, até 50 MB. O PDF é a prancha (docs/sheet.md).

use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::ipc::{InvokeBody, Request};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

use crate::error::{StoreError, StoreResult};

const MAX_EXPORT_BYTES: usize = 50 * 1024 * 1024;
const MAX_META_BYTES: usize = 4 * 1024;

#[derive(Debug, Deserialize, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    Png,
    Jpeg,
    Pdf,
}

impl ExportFormat {
    fn extensions(self) -> &'static [&'static str] {
        match self {
            ExportFormat::Png => &["png"],
            ExportFormat::Jpeg => &["jpg", "jpeg"],
            ExportFormat::Pdf => &["pdf"],
        }
    }

    fn label(self) -> &'static str {
        match self {
            ExportFormat::Png => "Imagem PNG",
            ExportFormat::Jpeg => "Imagem JPEG",
            ExportFormat::Pdf => "Documento PDF",
        }
    }

    fn matches(self, bytes: &[u8]) -> bool {
        match self {
            ExportFormat::Png => {
                bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A])
            }
            ExportFormat::Jpeg => bytes.starts_with(&[0xFF, 0xD8, 0xFF]),
            ExportFormat::Pdf => bytes.starts_with(b"%PDF-"),
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportMeta {
    /// Nome sugerido no diálogo (sem pasta).
    pub file_name: String,
    pub format: ExportFormat,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    /// Nome do arquivo gravado; None se o usuário cancelou o diálogo.
    pub file_name: Option<String>,
}

/// Corpo: [4 bytes: tamanho N do JSON, little-endian][N bytes: JSON de ExportMeta][imagem].
pub fn parse_export_body(body: &[u8]) -> StoreResult<(ExportMeta, &[u8])> {
    let invalid = || StoreError::Invalid("Corpo de export_image malformado".into());
    let header: [u8; 4] = body
        .get(..4)
        .and_then(|h| h.try_into().ok())
        .ok_or_else(invalid)?;
    let meta_len = u32::from_le_bytes(header) as usize;
    if meta_len > MAX_META_BYTES {
        return Err(invalid());
    }
    let meta: ExportMeta =
        serde_json::from_slice(body.get(4..4 + meta_len).ok_or_else(invalid)?)
            .map_err(|e| StoreError::Invalid(format!("Metadados da exportação inválidos: {e}")))?;
    let bytes = &body[4 + meta_len..];
    if bytes.is_empty() || bytes.len() > MAX_EXPORT_BYTES {
        return Err(StoreError::Invalid(
            "Arquivo vazio ou maior que 50 MB".into(),
        ));
    }
    if !meta.format.matches(bytes) {
        return Err(StoreError::Invalid(
            "O conteúdo não é do formato informado".into(),
        ));
    }
    Ok((meta, bytes))
}

/// Nome sugerido seguro: sem pastas nem caracteres de controle, com a extensão certa.
pub fn suggested_name(name: &str, format: ExportFormat) -> String {
    let cleaned: String = name
        .chars()
        .filter(|c| {
            !c.is_control() && !matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|')
        })
        .take(120)
        .collect();
    let stem = cleaned.trim().trim_start_matches('.');
    let stem = if stem.is_empty() { "planta" } else { stem };
    with_extension(Path::new(stem), format)
        .to_string_lossy()
        .into_owned()
}

/// Garante uma extensão do formato (o diálogo do Linux nem sempre a acrescenta).
pub fn with_extension(path: &Path, format: ExportFormat) -> PathBuf {
    let ok = path.extension().and_then(|e| e.to_str()).is_some_and(|e| {
        format
            .extensions()
            .contains(&e.to_ascii_lowercase().as_str())
    });
    if ok {
        path.to_path_buf()
    } else {
        let mut name = path.as_os_str().to_owned();
        name.push(".");
        name.push(format.extensions()[0]);
        PathBuf::from(name)
    }
}

/// Grava de forma atômica: arquivo temporário na mesma pasta, depois renomeia.
pub fn write_file(path: &Path, bytes: &[u8]) -> StoreResult<()> {
    let dir = path
        .parent()
        .ok_or_else(|| StoreError::Invalid("Pasta de destino inválida".into()))?;
    let io =
        |e: std::io::Error| StoreError::Invalid(format!("Não foi possível gravar o arquivo: {e}"));
    let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(io)?;
    tmp.write_all(bytes).map_err(io)?;
    tmp.persist(path).map_err(|e| io(e.error))?;
    Ok(())
}

#[tauri::command(async)]
pub fn export_image(app: AppHandle, request: Request<'_>) -> StoreResult<ExportResult> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err(StoreError::Invalid(
            "export_image espera um corpo binário".into(),
        ));
    };
    let (meta, bytes) = parse_export_body(body)?;
    let chosen = app
        .dialog()
        .file()
        .set_title(if meta.format == ExportFormat::Pdf {
            "Exportar PDF"
        } else {
            "Exportar imagem"
        })
        .set_file_name(suggested_name(&meta.file_name, meta.format))
        .add_filter(meta.format.label(), meta.format.extensions())
        .blocking_save_file();
    let Some(chosen) = chosen else {
        return Ok(ExportResult { file_name: None });
    };
    let path = chosen
        .into_path()
        .map_err(|_| StoreError::Invalid("Destino escolhido não é um arquivo local".into()))?;
    let path = with_extension(&path, meta.format);
    write_file(&path, bytes)?;
    Ok(ExportResult {
        file_name: path.file_name().map(|n| n.to_string_lossy().into_owned()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3];

    fn body(meta: &str, bytes: &[u8]) -> Vec<u8> {
        let mut out = (meta.len() as u32).to_le_bytes().to_vec();
        out.extend_from_slice(meta.as_bytes());
        out.extend_from_slice(bytes);
        out
    }

    #[test]
    fn aceita_png_e_confere_o_conteudo() {
        let b = body(r#"{"fileName":"Casa","format":"png"}"#, PNG);
        let (meta, bytes) = parse_export_body(&b).unwrap();
        assert_eq!(meta.format, ExportFormat::Png);
        assert_eq!(bytes, PNG);
        let jpeg_meta = body(r#"{"fileName":"Casa","format":"jpeg"}"#, PNG);
        assert!(parse_export_body(&jpeg_meta).is_err());
        assert!(parse_export_body(&body(r#"{"fileName":"x","format":"gif"}"#, PNG)).is_err());
        assert!(parse_export_body(&body(r#"{"fileName":"x","format":"png"}"#, b"")).is_err());
        assert!(parse_export_body(&[1, 0]).is_err());
    }

    #[test]
    fn aceita_pdf_so_com_cabecalho_de_pdf() {
        let pdf = b"%PDF-1.7\n...";
        let b = body(r#"{"fileName":"Casa","format":"pdf"}"#, pdf);
        assert_eq!(parse_export_body(&b).unwrap().0.format, ExportFormat::Pdf);
        assert!(parse_export_body(&body(r#"{"fileName":"Casa","format":"pdf"}"#, PNG)).is_err());
        assert_eq!(suggested_name("Casa", ExportFormat::Pdf), "Casa.pdf");
    }

    #[test]
    fn nome_sugerido_sem_pastas_e_com_extensao() {
        assert_eq!(
            suggested_name("../../etc/passwd", ExportFormat::Png),
            "etcpasswd.png"
        );
        assert_eq!(
            suggested_name("Casa: térreo", ExportFormat::Jpeg),
            "Casa térreo.jpg"
        );
        assert_eq!(suggested_name("  ", ExportFormat::Png), "planta.png");
        assert_eq!(suggested_name("foto.JPEG", ExportFormat::Jpeg), "foto.JPEG");
    }

    #[test]
    fn extensao_acrescentada_e_gravacao_atomica() {
        let dir = tempfile::tempdir().unwrap();
        let path = with_extension(&dir.path().join("planta"), ExportFormat::Png);
        assert_eq!(path.file_name().unwrap(), "planta.png");
        write_file(&path, PNG).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), PNG);
        write_file(&path, b"novo").unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"novo");
    }
}
