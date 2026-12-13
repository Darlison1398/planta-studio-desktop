use serde::Serialize;

/// Erro devolvido à interface como `{ code, message }`. As mensagens são para o usuário (pt-BR);
/// detalhes técnicos de E/S e SQLite vão na mensagem, sem caminhos fora da pasta do app.
#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("{0}")]
    NotFound(String),
    #[error("{0}")]
    Invalid(String),
    #[error("{0}")]
    Conflict(String),
    #[error("Erro de banco de dados: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("Erro de arquivo: {0}")]
    Io(#[from] std::io::Error),
}

impl StoreError {
    fn code(&self) -> &'static str {
        match self {
            StoreError::NotFound(_) => "not_found",
            StoreError::Invalid(_) => "invalid",
            StoreError::Conflict(_) => "conflict",
            StoreError::Db(_) => "db",
            StoreError::Io(_) => "io",
        }
    }
}

impl Serialize for StoreError {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("StoreError", 2)?;
        s.serialize_field("code", self.code())?;
        s.serialize_field("message", &self.to_string())?;
        s.end()
    }
}

pub type StoreResult<T> = Result<T, StoreError>;
