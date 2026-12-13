//! Comandos expostos à interface. Cada um precisa estar em build.rs (manifesto) e na capability
//! (capabilities/default.json); nada além desta lista chega ao banco ou ao disco.
//! A lógica fica em store.rs; aqui só há adaptação de tipos e o acesso exclusivo ao Store.

use std::sync::Mutex;

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::State;

use crate::error::{StoreError, StoreResult};
use crate::store::{
    AssetInfo, NewAsset, OpenedProject, ProjectSummary, Revision, RevisionInfo, RevisionKind, Store,
};

pub type StoreState = Mutex<Store>;

fn with_store<T>(
    state: &StoreState,
    f: impl FnOnce(&mut Store) -> StoreResult<T>,
) -> StoreResult<T> {
    // Um comando que falhou no meio não deixa o banco inconsistente (transações), então
    // um Mutex "envenenado" pode ser reaproveitado com segurança.
    let mut store = state
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    f(&mut store)
}

// Comandos `async`: rodam fora da thread da janela, para leitura de imagens grandes
// não travar a interface.

#[tauri::command(async)]
pub fn list_projects(state: State<'_, StoreState>) -> StoreResult<Vec<ProjectSummary>> {
    with_store(&state, |s| s.list_projects())
}

#[tauri::command(async)]
pub fn create_project(
    state: State<'_, StoreState>,
    id: String,
    name: String,
    document_json: String,
) -> StoreResult<ProjectSummary> {
    with_store(&state, |s| s.create_project(&id, &name, &document_json))
}

#[tauri::command(async)]
pub fn open_project(state: State<'_, StoreState>, id: String) -> StoreResult<OpenedProject> {
    with_store(&state, |s| s.open_project(&id))
}

#[tauri::command(async)]
pub fn rename_project(
    state: State<'_, StoreState>,
    id: String,
    name: String,
) -> StoreResult<ProjectSummary> {
    with_store(&state, |s| s.rename_project(&id, &name))
}

#[tauri::command(async)]
pub fn duplicate_project(
    state: State<'_, StoreState>,
    source_id: String,
    new_id: String,
    new_name: String,
    document_json: String,
) -> StoreResult<ProjectSummary> {
    with_store(&state, |s| {
        s.duplicate_project(&source_id, &new_id, &new_name, &document_json)
    })
}

#[tauri::command(async)]
pub fn delete_project(state: State<'_, StoreState>, id: String) -> StoreResult<()> {
    with_store(&state, |s| s.delete_project(&id))
}

#[tauri::command(async)]
pub fn save_document(
    state: State<'_, StoreState>,
    project_id: String,
    kind: RevisionKind,
    document_json: String,
) -> StoreResult<RevisionInfo> {
    with_store(&state, |s| {
        s.save_document(&project_id, kind, &document_json)
    })
}

#[tauri::command(async)]
pub fn list_revisions(
    state: State<'_, StoreState>,
    project_id: String,
) -> StoreResult<Vec<RevisionInfo>> {
    with_store(&state, |s| s.list_revisions(&project_id))
}

#[tauri::command(async)]
pub fn load_revision(
    state: State<'_, StoreState>,
    project_id: String,
    revision_id: i64,
) -> StoreResult<Revision> {
    with_store(&state, |s| s.load_revision(&project_id, revision_id))
}

#[tauri::command(async)]
pub fn list_assets(
    state: State<'_, StoreState>,
    project_id: String,
) -> StoreResult<Vec<AssetInfo>> {
    with_store(&state, |s| s.list_assets(&project_id))
}

/// Corpo binário: [4 bytes: tamanho N do JSON, little-endian][N bytes: JSON de NewAsset][imagem].
/// Assim a imagem viaja sem base64 e os metadados (que podem ter acentos) sem cabeçalhos HTTP.
#[tauri::command(async)]
pub fn import_asset(state: State<'_, StoreState>, request: Request<'_>) -> StoreResult<AssetInfo> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err(StoreError::Invalid(
            "import_asset espera um corpo binário".into(),
        ));
    };
    let (meta, bytes) = split_asset_body(body)?;
    with_store(&state, |s| s.import_asset(&meta, bytes))
}

fn split_asset_body(body: &[u8]) -> StoreResult<(NewAsset, &[u8])> {
    let invalid = || StoreError::Invalid("Corpo de import_asset malformado".into());
    let header: [u8; 4] = body
        .get(..4)
        .and_then(|h| h.try_into().ok())
        .ok_or_else(invalid)?;
    let meta_len = u32::from_le_bytes(header) as usize;
    if meta_len > 64 * 1024 {
        return Err(invalid());
    }
    let meta_bytes = body.get(4..4 + meta_len).ok_or_else(invalid)?;
    let meta: NewAsset = serde_json::from_slice(meta_bytes)
        .map_err(|e| StoreError::Invalid(format!("Metadados da imagem inválidos: {e}")))?;
    Ok((meta, &body[4 + meta_len..]))
}

/// Devolve os bytes crus (ArrayBuffer no JS), sem passar por JSON.
#[tauri::command(async)]
pub fn read_asset(
    state: State<'_, StoreState>,
    project_id: String,
    asset_id: String,
) -> StoreResult<Response> {
    with_store(&state, |s| s.read_asset(&project_id, &asset_id)).map(Response::new)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn separa_metadados_e_bytes() {
        let meta =
            r#"{"projectId":"p","assetId":"a","fileName":"plantá.png","widthPx":2,"heightPx":3}"#
                .as_bytes();
        let mut body = (meta.len() as u32).to_le_bytes().to_vec();
        body.extend_from_slice(meta);
        body.extend_from_slice(b"IMG");
        let (parsed, bytes) = split_asset_body(&body).unwrap();
        assert_eq!(parsed.file_name, "plantá.png");
        assert_eq!(bytes, b"IMG");
    }

    #[test]
    fn recusa_corpo_malformado() {
        assert!(split_asset_body(b"").is_err());
        assert!(split_asset_body(&[255, 255, 255, 255, b'{']).is_err());
        assert!(split_asset_body(&[2, 0, 0, 0, b'{', b'}']).is_err()); // campos ausentes
        let extra = br#"{"projectId":"p","assetId":"a","fileName":"x","widthPx":2,"heightPx":3,"path":"/etc"}"#;
        let mut body = (extra.len() as u32).to_le_bytes().to_vec();
        body.extend_from_slice(extra);
        assert!(split_asset_body(&body).is_err());
    }
}
