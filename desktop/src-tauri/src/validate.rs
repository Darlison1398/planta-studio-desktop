//! Validação de tudo o que chega da interface. A interface também valida (Zod), mas o processo
//! nativo não confia nela: ids viram nomes de pasta, então precisam ser estritamente uuids.

use crate::error::{StoreError, StoreResult};

pub const MAX_DOCUMENT_BYTES: usize = 50 * 1024 * 1024;
pub const MAX_IMAGE_BYTES: usize = 50 * 1024 * 1024;
pub const MAX_IMAGE_SIDE_PX: u32 = 12_000;
pub const MAX_IMAGE_PIXELS: u64 = 50_000_000;
const MAX_NAME_CHARS: usize = 200;
const MAX_FILE_NAME_CHARS: usize = 255;

/// uuid no formato canônico (8-4-4-4-12, hexadecimal minúsculo ou maiúsculo).
pub fn id(value: &str) -> StoreResult<&str> {
    let groups: Vec<&str> = value.split('-').collect();
    let lengths_ok = groups.iter().map(|g| g.len()).eq([8, 4, 4, 4, 12]);
    let hex_ok = groups
        .iter()
        .all(|g| g.chars().all(|c| c.is_ascii_hexdigit()));
    if lengths_ok && hex_ok {
        Ok(value)
    } else {
        Err(StoreError::Invalid(format!("Id inválido: {value:.40}")))
    }
}

/// Nome de projeto: sem espaços nas pontas, de 1 a 200 caracteres.
pub fn project_name(value: &str) -> StoreResult<String> {
    let trimmed = value.trim();
    let count = trimmed.chars().count();
    if count == 0 || count > MAX_NAME_CHARS {
        return Err(StoreError::Invalid(format!(
            "O nome precisa ter de 1 a {MAX_NAME_CHARS} caracteres"
        )));
    }
    Ok(trimmed.to_owned())
}

/// Nome do arquivo original, só informativo (nunca vira caminho no disco).
pub fn file_name(value: &str) -> StoreResult<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() || trimmed.chars().count() > MAX_FILE_NAME_CHARS {
        return Err(StoreError::Invalid("Nome de arquivo inválido".into()));
    }
    Ok(trimmed.to_owned())
}

/// Confere que o documento é JSON, que cabe no limite e que pertence ao projeto.
/// Devolve a versão do esquema. A validação completa é do Zod, ao abrir.
pub fn document(project_id: &str, json: &str) -> StoreResult<i64> {
    if json.len() > MAX_DOCUMENT_BYTES {
        return Err(StoreError::Invalid("Documento maior que 50 MB".into()));
    }
    let value: serde_json::Value = serde_json::from_str(json)
        .map_err(|e| StoreError::Invalid(format!("Documento não é JSON válido: {e}")))?;
    if value.get("id").and_then(|v| v.as_str()) != Some(project_id) {
        return Err(StoreError::Invalid(
            "O documento não pertence a este projeto".into(),
        ));
    }
    value
        .get("schemaVersion")
        .and_then(|v| v.as_i64())
        .filter(|v| *v >= 1)
        .ok_or_else(|| StoreError::Invalid("Documento sem schemaVersion válido".into()))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageMime {
    Png,
    Jpeg,
    Webp,
}

impl ImageMime {
    pub fn as_str(self) -> &'static str {
        match self {
            ImageMime::Png => "image/png",
            ImageMime::Jpeg => "image/jpeg",
            ImageMime::Webp => "image/webp",
        }
    }

    pub fn extension(self) -> &'static str {
        match self {
            ImageMime::Png => "png",
            ImageMime::Jpeg => "jpg",
            ImageMime::Webp => "webp",
        }
    }

    pub fn from_mime(value: &str) -> StoreResult<Self> {
        match value {
            "image/png" => Ok(ImageMime::Png),
            "image/jpeg" => Ok(ImageMime::Jpeg),
            "image/webp" => Ok(ImageMime::Webp),
            _ => Err(StoreError::Invalid(format!(
                "Tipo de imagem desconhecido: {value:.40}"
            ))),
        }
    }
}

/// Tipo da imagem pela assinatura dos bytes (mesma regra de domain/images/imageFile.ts).
pub fn image_mime(bytes: &[u8]) -> StoreResult<ImageMime> {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]) {
        Ok(ImageMime::Png)
    } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        Ok(ImageMime::Jpeg)
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Ok(ImageMime::Webp)
    } else {
        Err(StoreError::Invalid(
            "Formato não suportado: use PNG, JPEG ou WEBP".into(),
        ))
    }
}

pub fn image_size(bytes: &[u8]) -> StoreResult<()> {
    if bytes.is_empty() {
        return Err(StoreError::Invalid("Arquivo vazio".into()));
    }
    if bytes.len() > MAX_IMAGE_BYTES {
        return Err(StoreError::Invalid("Imagem maior que 50 MB".into()));
    }
    Ok(())
}

pub fn image_dimensions(width: u32, height: u32) -> StoreResult<()> {
    let side_ok =
        (1..=MAX_IMAGE_SIDE_PX).contains(&width) && (1..=MAX_IMAGE_SIDE_PX).contains(&height);
    if !side_ok || u64::from(width) * u64::from(height) > MAX_IMAGE_PIXELS {
        return Err(StoreError::Invalid(format!(
            "Dimensões fora do limite: {width} × {height} px"
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "0b9e3f4c-1d2a-4c5b-9e8f-7a6b5c4d3e2f";

    #[test]
    fn ids_precisam_ser_uuid() {
        assert!(id(ID).is_ok());
        for bad in [
            "",
            "../etc",
            "0b9e3f4c-1d2a-4c5b-9e8f-7a6b5c4d3e2",
            "0b9e3f4c/1d2a-4c5b-9e8f-7a6b5c4d3e2f",
        ] {
            assert!(id(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn nomes_sao_aparados_e_limitados() {
        assert_eq!(project_name("  Casa  ").unwrap(), "Casa");
        assert!(project_name("   ").is_err());
        assert!(project_name(&"á".repeat(200)).is_ok());
        assert!(project_name(&"á".repeat(201)).is_err());
    }

    #[test]
    fn documento_precisa_ser_json_do_proprio_projeto() {
        let ok = format!(r#"{{"id":"{ID}","schemaVersion":1}}"#);
        assert_eq!(document(ID, &ok).unwrap(), 1);
        assert!(document(ID, "{").is_err());
        assert!(document(ID, r#"{"id":"outro","schemaVersion":1}"#).is_err());
        assert!(document(ID, &format!(r#"{{"id":"{ID}"}}"#)).is_err());
    }

    #[test]
    fn imagens_pela_assinatura_e_limites() {
        assert_eq!(
            image_mime(b"\x89PNG\r\n\x1a\nresto").unwrap(),
            ImageMime::Png
        );
        assert_eq!(image_mime(b"\xff\xd8\xff\xe0").unwrap(), ImageMime::Jpeg);
        assert_eq!(
            image_mime(b"RIFF\0\0\0\0WEBPVP8 ").unwrap(),
            ImageMime::Webp
        );
        assert!(image_mime(b"GIF89a").is_err());
        assert!(image_dimensions(12_000, 4_000).is_ok());
        assert!(image_dimensions(12_001, 10).is_err());
        assert!(image_dimensions(10_000, 6_000).is_err());
        assert!(image_dimensions(0, 10).is_err());
    }
}
