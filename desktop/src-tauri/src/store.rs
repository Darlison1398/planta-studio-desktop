//! Persistência do Planta Studio: um banco SQLite e uma pasta de assets por projeto.
//! Sem dependência do Tauri, para ser testada com `cargo test` numa pasta temporária.
//! Regras e esquema: docs/database.md.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use chrono::NaiveDate;
use rusqlite::{params, Connection, OptionalExtension, Transaction};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::error::{StoreError, StoreResult};
use crate::validate;

pub const DB_FILE: &str = "planta-studio.db";
/// Revisões automáticas mantidas por projeto (as manuais ficam todas).
pub const MAX_AUTO_REVISIONS: i64 = 20;
/// Dias de backups do banco e de permanência na lixeira interna.
pub const KEEP_DAYS: u64 = 7;
const BACKUP_DIR: &str = "backups";
const TRASH_DIR: &str = "trash";

/// O que a manutenção diária fez (para o log).
#[derive(Debug, PartialEq, Eq)]
pub struct Maintenance {
    pub created_backup: Option<String>,
    pub removed_backups: usize,
    pub purged_trash: usize,
}

/// Migrações em ordem; a posição + 1 é a versão gravada em `PRAGMA user_version`.
const MIGRATIONS: &[&str] = &[include_str!("../migrations/0001_init.sql")];

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    pub opened_at: Option<String>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum RevisionKind {
    Manual,
    Auto,
}

impl RevisionKind {
    fn as_str(self) -> &'static str {
        match self {
            RevisionKind::Manual => "manual",
            RevisionKind::Auto => "auto",
        }
    }

    fn parse(value: &str) -> Self {
        if value == "auto" {
            RevisionKind::Auto
        } else {
            RevisionKind::Manual
        }
    }
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RevisionInfo {
    pub id: i64,
    pub project_id: String,
    pub schema_version: i64,
    pub kind: RevisionKind,
    pub saved_at: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Revision {
    #[serde(flatten)]
    pub info: RevisionInfo,
    pub document_json: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OpenedProject {
    pub project: ProjectSummary,
    pub revision: Revision,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AssetInfo {
    pub id: String,
    pub project_id: String,
    pub sha256: String,
    pub mime: String,
    pub file_name: String,
    pub size_bytes: i64,
    pub width_px: i64,
    pub height_px: i64,
    pub created_at: String,
}

/// Dados que acompanham os bytes de uma imagem importada.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct NewAsset {
    pub project_id: String,
    pub asset_id: String,
    pub file_name: String,
    pub width_px: u32,
    pub height_px: u32,
}

pub struct Store {
    root: PathBuf,
    conn: Connection,
}

fn now() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

fn today() -> NaiveDate {
    chrono::Local::now().date_naive()
}

fn sha256_hex(bytes: &[u8]) -> String {
    Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// Grava de forma atômica: arquivo temporário na mesma pasta, fsync, rename.
/// Uma queda no meio deixa o arquivo antigo (ou nenhum), nunca um pela metade.
fn write_atomic(path: &Path, bytes: &[u8]) -> StoreResult<()> {
    let dir = path
        .parent()
        .ok_or_else(|| StoreError::Invalid("Caminho sem pasta".into()))?;
    fs::create_dir_all(dir)?;
    let mut tmp = tempfile::NamedTempFile::new_in(dir)?;
    tmp.write_all(bytes)?;
    tmp.as_file().sync_all()?;
    tmp.persist(path).map_err(|e| StoreError::Io(e.error))?;
    Ok(())
}

const PROJECT_COLUMNS: &str = "id, name, created_at, updated_at, opened_at";

fn project_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ProjectSummary> {
    Ok(ProjectSummary {
        id: row.get(0)?,
        name: row.get(1)?,
        created_at: row.get(2)?,
        updated_at: row.get(3)?,
        opened_at: row.get(4)?,
    })
}

const REVISION_COLUMNS: &str = "id, project_id, schema_version, kind, saved_at";

fn revision_info_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<RevisionInfo> {
    Ok(RevisionInfo {
        id: row.get(0)?,
        project_id: row.get(1)?,
        schema_version: row.get(2)?,
        kind: RevisionKind::parse(&row.get::<_, String>(3)?),
        saved_at: row.get(4)?,
    })
}

const ASSET_COLUMNS: &str =
    "id, project_id, sha256, mime, file_name, size_bytes, width_px, height_px, created_at";

fn asset_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<AssetInfo> {
    Ok(AssetInfo {
        id: row.get(0)?,
        project_id: row.get(1)?,
        sha256: row.get(2)?,
        mime: row.get(3)?,
        file_name: row.get(4)?,
        size_bytes: row.get(5)?,
        width_px: row.get(6)?,
        height_px: row.get(7)?,
        created_at: row.get(8)?,
    })
}

fn not_found_project(id: &str) -> StoreError {
    StoreError::NotFound(format!("Projeto não encontrado: {id}"))
}

fn insert_revision(
    tx: &Transaction<'_>,
    project_id: &str,
    kind: RevisionKind,
    document_json: &str,
    saved_at: &str,
) -> StoreResult<RevisionInfo> {
    let schema_version = validate::document(project_id, document_json)?;
    tx.execute(
        "INSERT INTO document_revisions (project_id, schema_version, kind, document_json, saved_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            project_id,
            schema_version,
            kind.as_str(),
            document_json,
            saved_at
        ],
    )?;
    Ok(RevisionInfo {
        id: tx.last_insert_rowid(),
        project_id: project_id.to_owned(),
        schema_version,
        kind,
        saved_at: saved_at.to_owned(),
    })
}

impl Store {
    /// Abre (ou cria) o banco em `root` e aplica as migrações pendentes.
    pub fn open(root: impl Into<PathBuf>) -> StoreResult<Self> {
        let root = root.into();
        fs::create_dir_all(&root)?;
        let conn = Connection::open(root.join(DB_FILE))?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        let mut store = Store { root, conn };
        store.migrate()?;
        Ok(store)
    }

    fn migrate(&mut self) -> StoreResult<()> {
        let current = self.schema_version()?;
        if current > MIGRATIONS.len() {
            return Err(StoreError::Invalid(format!(
                "O banco é de uma versão mais nova do app (esquema {current})"
            )));
        }
        for (index, sql) in MIGRATIONS.iter().enumerate().skip(current) {
            let tx = self.conn.transaction()?;
            tx.execute_batch(sql)?;
            tx.pragma_update(None, "user_version", (index + 1) as i64)?;
            tx.commit()?;
        }
        Ok(())
    }

    pub fn schema_version(&self) -> StoreResult<usize> {
        let version: i64 = self
            .conn
            .pragma_query_value(None, "user_version", |r| r.get(0))?;
        Ok(usize::try_from(version).unwrap_or(0))
    }

    fn assets_dir(&self, project_id: &str) -> PathBuf {
        self.root.join("projects").join(project_id).join("assets")
    }

    fn asset_path(&self, asset: &AssetInfo) -> StoreResult<PathBuf> {
        let ext = validate::ImageMime::from_mime(&asset.mime)?.extension();
        Ok(self
            .assets_dir(&asset.project_id)
            .join(format!("{}.{ext}", asset.sha256)))
    }

    // ---------------------------------------------------------------- projetos

    /// Projetos do mais recentemente aberto (ou alterado) para o mais antigo.
    pub fn list_projects(&self) -> StoreResult<Vec<ProjectSummary>> {
        let mut stmt = self.conn.prepare(&format!(
            "SELECT {PROJECT_COLUMNS} FROM projects
             ORDER BY coalesce(opened_at, updated_at) DESC, name"
        ))?;
        let rows = stmt.query_map([], project_from_row)?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn get_project(&self, id: &str) -> StoreResult<ProjectSummary> {
        validate::id(id)?;
        self.conn
            .query_row(
                &format!("SELECT {PROJECT_COLUMNS} FROM projects WHERE id = ?1"),
                [id],
                project_from_row,
            )
            .optional()?
            .ok_or_else(|| not_found_project(id))
    }

    /// Cria o projeto com o documento inicial como primeira revisão (manual).
    pub fn create_project(
        &mut self,
        id: &str,
        name: &str,
        document_json: &str,
    ) -> StoreResult<ProjectSummary> {
        validate::id(id)?;
        let name = validate::project_name(name)?;
        let at = now();
        let tx = self.conn.transaction()?;
        let exists: bool = tx.query_row(
            "SELECT EXISTS (SELECT 1 FROM projects WHERE id = ?1)",
            [id],
            |r| r.get(0),
        )?;
        if exists {
            return Err(StoreError::Conflict(format!(
                "Já existe um projeto com o id {id}"
            )));
        }
        tx.execute(
            "INSERT INTO projects (id, name, created_at, updated_at, opened_at)
             VALUES (?1, ?2, ?3, ?3, ?3)",
            params![id, name, at],
        )?;
        insert_revision(&tx, id, RevisionKind::Manual, document_json, &at)?;
        tx.commit()?;
        self.get_project(id)
    }

    /// Marca como aberto agora e devolve a revisão mais recente.
    pub fn open_project(&mut self, id: &str) -> StoreResult<OpenedProject> {
        validate::id(id)?;
        let changed = self.conn.execute(
            "UPDATE projects SET opened_at = ?2 WHERE id = ?1",
            params![id, now()],
        )?;
        if changed == 0 {
            return Err(not_found_project(id));
        }
        let latest: i64 = self
            .conn
            .query_row(
                "SELECT id FROM document_revisions WHERE project_id = ?1 ORDER BY id DESC LIMIT 1",
                [id],
                |r| r.get(0),
            )
            .optional()?
            .ok_or_else(|| {
                StoreError::NotFound("O projeto não tem nenhuma revisão salva".into())
            })?;
        Ok(OpenedProject {
            project: self.get_project(id)?,
            revision: self.load_revision(id, latest)?,
        })
    }

    pub fn rename_project(&mut self, id: &str, name: &str) -> StoreResult<ProjectSummary> {
        validate::id(id)?;
        let name = validate::project_name(name)?;
        let changed = self.conn.execute(
            "UPDATE projects SET name = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, name, now()],
        )?;
        if changed == 0 {
            return Err(not_found_project(id));
        }
        self.get_project(id)
    }

    /// Cria `new_id` com o documento dado (já com o id novo, preparado pela interface) e
    /// cópias dos assets do original, com os mesmos ids de asset.
    pub fn duplicate_project(
        &mut self,
        source_id: &str,
        new_id: &str,
        new_name: &str,
        document_json: &str,
    ) -> StoreResult<ProjectSummary> {
        validate::id(source_id)?;
        let assets = self.list_assets(source_id)?;
        self.get_project(source_id)?;
        let created = self.create_project(new_id, new_name, document_json)?;

        let copy = |store: &mut Store| -> StoreResult<()> {
            let target_dir = store.assets_dir(new_id);
            fs::create_dir_all(&target_dir)?;
            for asset in &assets {
                let from = store.asset_path(asset)?;
                fs::copy(&from, target_dir.join(from.file_name().unwrap_or_default()))?;
            }
            // Um único INSERT ... SELECT: atômico por si só.
            store.conn.execute(
                &format!(
                    "INSERT INTO assets ({ASSET_COLUMNS})
                     SELECT id, ?2, sha256, mime, file_name, size_bytes, width_px, height_px, created_at
                     FROM assets WHERE project_id = ?1"
                ),
                params![source_id, new_id],
            )?;
            Ok(())
        };
        if let Err(error) = copy(self) {
            // Sem projeto pela metade: desfaz a criação.
            let _ = self.remove_project(new_id, false);
            return Err(error);
        }
        Ok(created)
    }

    /// Apaga o projeto do banco (revisões e assets em cascata). A pasta de imagens vai para a
    /// lixeira interna (`trash/`) por `KEEP_DAYS` dias: junto com o backup diário do banco, o
    /// projeto ainda pode ser recuperado manualmente.
    pub fn delete_project(&mut self, id: &str) -> StoreResult<()> {
        self.remove_project(id, true)
    }

    fn remove_project(&mut self, id: &str, to_trash: bool) -> StoreResult<()> {
        validate::id(id)?;
        let changed = self
            .conn
            .execute("DELETE FROM projects WHERE id = ?1", [id])?;
        if changed == 0 {
            return Err(not_found_project(id));
        }
        let dir = self.root.join("projects").join(id);
        if !dir.exists() {
            return Ok(());
        }
        if to_trash {
            let trash = self.root.join(TRASH_DIR);
            fs::create_dir_all(&trash)?;
            let target = trash.join(format!("{}_{id}", today()));
            if target.exists() {
                fs::remove_dir_all(&target)?;
            }
            fs::rename(&dir, &target)?;
        } else {
            fs::remove_dir_all(&dir)?;
        }
        Ok(())
    }

    // ---------------------------------------------------------------- manutenção

    /// Uma vez por dia (chamada ao abrir o app): cópia consistente do banco em `backups/`,
    /// mantendo as `KEEP_DAYS` mais recentes, e limpeza da lixeira com mais de `KEEP_DAYS` dias.
    pub fn daily_maintenance(&self, today: NaiveDate) -> StoreResult<Maintenance> {
        let backups = self.root.join(BACKUP_DIR);
        fs::create_dir_all(&backups)?;
        let name = format!("planta-studio-{today}.db");
        let target = backups.join(&name);
        let mut created_backup = None;
        if !target.exists() {
            // VACUUM INTO não sobrescreve: grava num temporário e renomeia (atômico).
            let tmp = backups.join(format!(".{name}.tmp"));
            if tmp.exists() {
                fs::remove_file(&tmp)?;
            }
            self.conn
                .execute("VACUUM INTO ?1", [tmp.to_string_lossy().as_ref()])?;
            fs::rename(&tmp, &target)?;
            created_backup = Some(name);
        }

        let mut existing: Vec<_> = fs::read_dir(&backups)?
            .filter_map(Result::ok)
            .map(|e| e.file_name().to_string_lossy().into_owned())
            .filter(|n| n.starts_with("planta-studio-") && n.ends_with(".db"))
            .collect();
        existing.sort(); // nomes com data ISO: ordem alfabética = cronológica
        let excess = existing.len().saturating_sub(KEEP_DAYS as usize);
        for old in &existing[..excess] {
            fs::remove_file(backups.join(old))?;
        }

        let mut purged_trash = 0;
        let trash = self.root.join(TRASH_DIR);
        if trash.exists() {
            let limit = today - chrono::Days::new(KEEP_DAYS);
            for entry in fs::read_dir(&trash)?.filter_map(Result::ok) {
                let name = entry.file_name().to_string_lossy().into_owned();
                let date = name
                    .split('_')
                    .next()
                    .and_then(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok());
                if date.is_some_and(|d| d < limit) {
                    fs::remove_dir_all(entry.path())?;
                    purged_trash += 1;
                }
            }
        }
        Ok(Maintenance {
            created_backup,
            removed_backups: excess,
            purged_trash,
        })
    }

    // ---------------------------------------------------------------- revisões

    /// Grava o documento como nova revisão. Mantém só as `MAX_AUTO_REVISIONS` automáticas
    /// mais recentes; as manuais nunca são descartadas.
    pub fn save_document(
        &mut self,
        project_id: &str,
        kind: RevisionKind,
        document_json: &str,
    ) -> StoreResult<RevisionInfo> {
        validate::id(project_id)?;
        let at = now();
        let tx = self.conn.transaction()?;
        let changed = tx.execute(
            "UPDATE projects SET updated_at = ?2 WHERE id = ?1",
            params![project_id, at],
        )?;
        if changed == 0 {
            return Err(not_found_project(project_id));
        }
        let info = insert_revision(&tx, project_id, kind, document_json, &at)?;
        if kind == RevisionKind::Auto {
            tx.execute(
                "DELETE FROM document_revisions
                 WHERE project_id = ?1 AND kind = 'auto' AND id NOT IN (
                   SELECT id FROM document_revisions
                   WHERE project_id = ?1 AND kind = 'auto' ORDER BY id DESC LIMIT ?2)",
                params![project_id, MAX_AUTO_REVISIONS],
            )?;
        }
        tx.commit()?;
        Ok(info)
    }

    /// Revisões do projeto, da mais recente para a mais antiga (sem o documento).
    pub fn list_revisions(&self, project_id: &str) -> StoreResult<Vec<RevisionInfo>> {
        self.get_project(project_id)?;
        let mut stmt = self.conn.prepare(&format!(
            "SELECT {REVISION_COLUMNS} FROM document_revisions WHERE project_id = ?1 ORDER BY id DESC"
        ))?;
        let rows = stmt.query_map([project_id], revision_info_from_row)?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    pub fn load_revision(&self, project_id: &str, revision_id: i64) -> StoreResult<Revision> {
        validate::id(project_id)?;
        self.conn
            .query_row(
                &format!(
                    "SELECT {REVISION_COLUMNS}, document_json FROM document_revisions
                     WHERE project_id = ?1 AND id = ?2"
                ),
                params![project_id, revision_id],
                |row| {
                    Ok(Revision {
                        info: revision_info_from_row(row)?,
                        document_json: row.get(5)?,
                    })
                },
            )
            .optional()?
            .ok_or_else(|| StoreError::NotFound(format!("Revisão não encontrada: {revision_id}")))
    }

    // ---------------------------------------------------------------- assets

    /// Guarda uma imagem do projeto. Confere de novo formato e limites. Se o mesmo conteúdo já
    /// existe no projeto, devolve o asset existente (com o id dele) sem gravar de novo.
    pub fn import_asset(&mut self, meta: &NewAsset, bytes: &[u8]) -> StoreResult<AssetInfo> {
        validate::id(&meta.project_id)?;
        validate::id(&meta.asset_id)?;
        let file_name = validate::file_name(&meta.file_name)?;
        validate::image_size(bytes)?;
        let mime = validate::image_mime(bytes)?;
        validate::image_dimensions(meta.width_px, meta.height_px)?;
        self.get_project(&meta.project_id)?;

        let sha256 = sha256_hex(bytes);
        let existing = self
            .conn
            .query_row(
                &format!(
                    "SELECT {ASSET_COLUMNS} FROM assets WHERE project_id = ?1 AND sha256 = ?2"
                ),
                params![meta.project_id, sha256],
                asset_from_row,
            )
            .optional()?;
        if let Some(asset) = existing {
            if !self.asset_path(&asset)?.exists() {
                write_atomic(&self.asset_path(&asset)?, bytes)?;
            }
            return Ok(asset);
        }

        let asset = AssetInfo {
            id: meta.asset_id.clone(),
            project_id: meta.project_id.clone(),
            sha256,
            mime: mime.as_str().to_owned(),
            file_name,
            size_bytes: bytes.len() as i64,
            width_px: i64::from(meta.width_px),
            height_px: i64::from(meta.height_px),
            created_at: now(),
        };
        // Arquivo primeiro: se o INSERT falhar, sobra no máximo um arquivo sem referência,
        // nunca uma linha apontando para um arquivo inexistente.
        write_atomic(&self.asset_path(&asset)?, bytes)?;
        let inserted = self.conn.execute(
            &format!(
                "INSERT INTO assets ({ASSET_COLUMNS}) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"
            ),
            params![
                asset.id,
                asset.project_id,
                asset.sha256,
                asset.mime,
                asset.file_name,
                asset.size_bytes,
                asset.width_px,
                asset.height_px,
                asset.created_at
            ],
        );
        match inserted {
            Ok(_) => Ok(asset),
            Err(rusqlite::Error::SqliteFailure(e, _))
                if e.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                Err(StoreError::Conflict(format!(
                    "Já existe um asset com o id {}",
                    asset.id
                )))
            }
            Err(e) => Err(e.into()),
        }
    }

    pub fn list_assets(&self, project_id: &str) -> StoreResult<Vec<AssetInfo>> {
        validate::id(project_id)?;
        let mut stmt = self.conn.prepare(&format!(
            "SELECT {ASSET_COLUMNS} FROM assets WHERE project_id = ?1 ORDER BY created_at, id"
        ))?;
        let rows = stmt.query_map([project_id], asset_from_row)?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// Bytes originais da imagem.
    pub fn read_asset(&self, project_id: &str, asset_id: &str) -> StoreResult<Vec<u8>> {
        validate::id(project_id)?;
        validate::id(asset_id)?;
        let asset = self
            .conn
            .query_row(
                &format!("SELECT {ASSET_COLUMNS} FROM assets WHERE project_id = ?1 AND id = ?2"),
                params![project_id, asset_id],
                asset_from_row,
            )
            .optional()?
            .ok_or_else(|| StoreError::NotFound(format!("Imagem não encontrada: {asset_id}")))?;
        match fs::read(self.asset_path(&asset)?) {
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                Err(StoreError::NotFound(format!(
                    "O arquivo da imagem \"{}\" sumiu da pasta do app",
                    asset.file_name
                )))
            }
            other => Ok(other?),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const P1: &str = "11111111-1111-4111-8111-111111111111";
    const P2: &str = "22222222-2222-4222-8222-222222222222";
    const A1: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const A2: &str = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const PNG: &[u8] = b"\x89PNG\r\n\x1a\nconteudo-de-teste";

    fn doc(id: &str, marker: u32) -> String {
        format!(r#"{{"schemaVersion":1,"id":"{id}","marker":{marker}}}"#)
    }

    fn store() -> (tempfile::TempDir, Store) {
        let dir = tempfile::tempdir().unwrap();
        let store = Store::open(dir.path()).unwrap();
        (dir, store)
    }

    fn asset(project: &str, id: &str) -> NewAsset {
        NewAsset {
            project_id: project.into(),
            asset_id: id.into(),
            file_name: "planta.png".into(),
            width_px: 600,
            height_px: 400,
        }
    }

    #[test]
    fn migra_uma_vez_e_reabre() {
        let dir = tempfile::tempdir().unwrap();
        {
            let mut s = Store::open(dir.path()).unwrap();
            assert_eq!(s.schema_version().unwrap(), MIGRATIONS.len());
            s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        }
        let s = Store::open(dir.path()).unwrap();
        assert_eq!(s.list_projects().unwrap().len(), 1);
    }

    #[test]
    fn recusa_banco_de_versao_mais_nova() {
        let dir = tempfile::tempdir().unwrap();
        drop(Store::open(dir.path()).unwrap());
        let conn = Connection::open(dir.path().join(DB_FILE)).unwrap();
        conn.pragma_update(None, "user_version", 99).unwrap();
        drop(conn);
        assert!(matches!(
            Store::open(dir.path()),
            Err(StoreError::Invalid(_))
        ));
    }

    #[test]
    fn cria_abre_e_salva() {
        let (_d, mut s) = store();
        let p = s.create_project(P1, "  Casa  ", &doc(P1, 0)).unwrap();
        assert_eq!(p.name, "Casa");
        assert!(matches!(
            s.create_project(P1, "Outra", &doc(P1, 0)),
            Err(StoreError::Conflict(_))
        ));

        s.save_document(P1, RevisionKind::Manual, &doc(P1, 1))
            .unwrap();
        let opened = s.open_project(P1).unwrap();
        assert_eq!(opened.revision.document_json, doc(P1, 1));
        assert!(opened.project.opened_at.is_some());
    }

    #[test]
    fn criar_com_documento_invalido_nao_deixa_projeto() {
        let (_d, mut s) = store();
        assert!(s.create_project(P1, "Casa", &doc(P2, 0)).is_err());
        assert!(s.list_projects().unwrap().is_empty());
    }

    #[test]
    fn salvar_documento_de_outro_projeto_e_recusado() {
        let (_d, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        assert!(matches!(
            s.save_document(P1, RevisionKind::Auto, &doc(P2, 1)),
            Err(StoreError::Invalid(_))
        ));
        assert!(matches!(
            s.save_document(P2, RevisionKind::Auto, &doc(P2, 1)),
            Err(StoreError::NotFound(_))
        ));
    }

    #[test]
    fn mantem_as_20_automaticas_mais_recentes_e_todas_as_manuais() {
        let (_d, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        for i in 1..=25 {
            s.save_document(P1, RevisionKind::Auto, &doc(P1, i))
                .unwrap();
        }
        s.save_document(P1, RevisionKind::Manual, &doc(P1, 99))
            .unwrap();
        let revs = s.list_revisions(P1).unwrap();
        let autos: Vec<_> = revs
            .iter()
            .filter(|r| r.kind == RevisionKind::Auto)
            .collect();
        assert_eq!(autos.len(), 20);
        assert_eq!(
            revs.iter()
                .filter(|r| r.kind == RevisionKind::Manual)
                .count(),
            2
        );
        // A mais antiga mantida é a 6ª automática.
        let oldest = autos.last().unwrap();
        assert_eq!(
            s.load_revision(P1, oldest.id).unwrap().document_json,
            doc(P1, 6)
        );
        assert_eq!(revs[0].kind, RevisionKind::Manual);
    }

    #[test]
    fn renomeia_e_valida_nome() {
        let (_d, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        assert_eq!(s.rename_project(P1, "Sobrado").unwrap().name, "Sobrado");
        assert!(matches!(
            s.rename_project(P1, "  "),
            Err(StoreError::Invalid(_))
        ));
        assert!(matches!(
            s.rename_project(P2, "X"),
            Err(StoreError::NotFound(_))
        ));
    }

    #[test]
    fn lista_pelo_aberto_mais_recente() {
        let (_d, mut s) = store();
        s.create_project(P1, "Primeiro", &doc(P1, 0)).unwrap();
        s.create_project(P2, "Segundo", &doc(P2, 0)).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(5));
        s.open_project(P1).unwrap();
        let names: Vec<_> = s
            .list_projects()
            .unwrap()
            .into_iter()
            .map(|p| p.name)
            .collect();
        assert_eq!(names, ["Primeiro", "Segundo"]);
    }

    #[test]
    fn assets_sao_gravados_lidos_e_deduplicados() {
        let (dir, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        let a = s.import_asset(&asset(P1, A1), PNG).unwrap();
        assert_eq!(a.mime, "image/png");
        assert_eq!(s.read_asset(P1, A1).unwrap(), PNG);
        let on_disk = dir
            .path()
            .join("projects")
            .join(P1)
            .join("assets")
            .join(format!("{}.png", a.sha256));
        assert!(on_disk.exists());

        // Mesmo conteúdo com outro id: reaproveita o existente.
        let again = s.import_asset(&asset(P1, A2), PNG).unwrap();
        assert_eq!(again.id, A1);
        assert_eq!(s.list_assets(P1).unwrap().len(), 1);
    }

    #[test]
    fn assets_invalidos_sao_recusados() {
        let (_d, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        assert!(s.import_asset(&asset(P1, A1), b"GIF89a....").is_err());
        let mut big = asset(P1, A1);
        big.width_px = 20_000;
        assert!(s.import_asset(&big, PNG).is_err());
        assert!(matches!(
            s.import_asset(&asset(P2, A1), PNG),
            Err(StoreError::NotFound(_))
        ));
        let mut traversal = asset(P1, A1);
        traversal.project_id = "../../etc".into();
        assert!(matches!(
            s.import_asset(&traversal, PNG),
            Err(StoreError::Invalid(_))
        ));
        assert!(s.list_assets(P1).unwrap().is_empty());
    }

    #[test]
    fn arquivo_ausente_vira_erro_claro() {
        let (dir, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        s.import_asset(&asset(P1, A1), PNG).unwrap();
        fs::remove_dir_all(dir.path().join("projects").join(P1)).unwrap();
        assert!(matches!(s.read_asset(P1, A1), Err(StoreError::NotFound(_))));
    }

    #[test]
    fn duplica_com_documento_novo_e_copia_dos_assets() {
        let (_d, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        s.import_asset(&asset(P1, A1), PNG).unwrap();

        let copy = s
            .duplicate_project(P1, P2, "Casa (cópia)", &doc(P2, 7))
            .unwrap();
        assert_eq!(copy.name, "Casa (cópia)");
        assert_eq!(
            s.open_project(P2).unwrap().revision.document_json,
            doc(P2, 7)
        );
        assert_eq!(s.read_asset(P2, A1).unwrap(), PNG);

        // A cópia é independente: apagar o original não afeta.
        s.delete_project(P1).unwrap();
        assert_eq!(s.read_asset(P2, A1).unwrap(), PNG);
    }

    fn date(s: &str) -> NaiveDate {
        NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
    }

    #[test]
    fn backup_diario_uma_vez_por_dia_mantendo_7() {
        let (dir, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        let first = s.daily_maintenance(date("2026-12-01")).unwrap();
        assert_eq!(
            first.created_backup.as_deref(),
            Some("planta-studio-2026-12-01.db")
        );
        assert_eq!(
            s.daily_maintenance(date("2026-12-01"))
                .unwrap()
                .created_backup,
            None
        );

        // O backup é um banco válido com os dados.
        let copy =
            Connection::open(dir.path().join("backups/planta-studio-2026-12-01.db")).unwrap();
        let n: i64 = copy
            .query_row("SELECT count(*) FROM projects", [], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 1);

        for day in 2..=9 {
            s.daily_maintenance(date(&format!("2026-12-{day:02}")))
                .unwrap();
        }
        let mut names: Vec<_> = fs::read_dir(dir.path().join("backups"))
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        assert_eq!(names.len(), 7);
        assert_eq!(names[0], "planta-studio-2026-12-03.db");
    }

    #[test]
    fn lixeira_e_limpa_depois_de_7_dias() {
        let (dir, mut s) = store();
        let trash = dir.path().join("trash");
        fs::create_dir_all(trash.join(format!("2026-12-01_{P1}"))).unwrap();
        fs::create_dir_all(trash.join(format!("2026-12-05_{P2}"))).unwrap();
        let report = s.daily_maintenance(date("2026-12-09")).unwrap();
        assert_eq!(report.purged_trash, 1);
        assert!(!trash.join(format!("2026-12-01_{P1}")).exists());
        assert!(trash.join(format!("2026-12-05_{P2}")).exists());
        s.create_project(P1, "x", &doc(P1, 0)).unwrap();
    }

    #[test]
    fn apagar_remove_linhas_e_arquivos() {
        let (dir, mut s) = store();
        s.create_project(P1, "Casa", &doc(P1, 0)).unwrap();
        s.import_asset(&asset(P1, A1), PNG).unwrap();
        s.delete_project(P1).unwrap();
        assert!(s.list_projects().unwrap().is_empty());
        assert!(!dir.path().join("projects").join(P1).exists());
        // As imagens ficam na lixeira por 7 dias.
        let in_trash = dir.path().join("trash").join(format!("{}_{P1}", today()));
        assert!(in_trash.join("assets").exists());
        let orphans: i64 = s
            .conn
            .query_row("SELECT count(*) FROM document_revisions", [], |r| r.get(0))
            .unwrap();
        assert_eq!(orphans, 0);
        assert!(matches!(s.delete_project(P1), Err(StoreError::NotFound(_))));
    }
}
