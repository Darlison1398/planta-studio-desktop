-- Planta Studio: esquema inicial (ver docs/database.md).
-- Unidades e geometria vivem dentro do JSON do documento; aqui ficam catálogo, revisões e assets.

CREATE TABLE projects (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 200),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  opened_at   TEXT
);

CREATE TABLE document_revisions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id     TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  schema_version INTEGER NOT NULL,
  kind           TEXT NOT NULL CHECK (kind IN ('manual', 'auto')),
  document_json  TEXT NOT NULL,
  saved_at       TEXT NOT NULL
);
CREATE INDEX idx_revisions_project ON document_revisions (project_id, id DESC);

CREATE TABLE assets (
  project_id  TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  id          TEXT NOT NULL,
  sha256      TEXT NOT NULL,
  mime        TEXT NOT NULL CHECK (mime IN ('image/png', 'image/jpeg', 'image/webp')),
  file_name   TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  width_px    INTEGER NOT NULL,
  height_px   INTEGER NOT NULL,
  created_at  TEXT NOT NULL,
  PRIMARY KEY (project_id, id),
  UNIQUE (project_id, sha256)
);

CREATE TABLE app_settings (
  key        TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);
