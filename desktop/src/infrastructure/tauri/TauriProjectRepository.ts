import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';
import type { ProjectDocument } from '@/domain/model/document';
import type { Id } from '@/domain/model/primitives';
import {
  assetInfoSchema,
  projectSummarySchema,
  revisionInfoSchema,
  type AssetInfo,
  type ProjectSummary,
  type RevisionInfo,
  type RevisionKind,
  type StoredRevision,
} from '@/domain/persistence/records';
import {
  RepositoryError,
  type NewAssetInput,
  type OpenedProject,
  type ProjectRepository,
  type RepositoryErrorCode,
} from '@/domain/ports/ProjectRepository';

const revisionSchema = revisionInfoSchema.extend({ documentJson: z.string() });
const openedSchema = z.object({ project: projectSummarySchema, revision: revisionSchema });

const nativeErrorSchema = z.object({
  code: z.enum(['not_found', 'invalid', 'conflict', 'db', 'io']),
  message: z.string(),
});

function toRepositoryError(error: unknown): RepositoryError {
  const parsed = nativeErrorSchema.safeParse(error);
  if (parsed.success) return new RepositoryError(parsed.data.code, parsed.data.message);
  const text = typeof error === 'string' ? error : error instanceof Error ? error.message : '';
  return new RepositoryError(
    'unknown',
    `Falha inesperada ao acessar os projetos${text ? `: ${text}` : ''}`,
  );
}

function badResponse(command: string, code: RepositoryErrorCode = 'invalid_response') {
  return new RepositoryError(code, `Resposta inesperada do aplicativo (${command})`);
}

async function call<T>(
  schema: z.ZodType<T>,
  command: string,
  args?: Record<string, unknown> | Uint8Array,
): Promise<T> {
  let raw: unknown;
  try {
    raw = await invoke(command, args);
  } catch (error) {
    throw toRepositoryError(error);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw badResponse(command);
  return parsed.data;
}

function toStoredRevision(
  revision: z.infer<typeof revisionSchema>,
  command: string,
): StoredRevision {
  const { documentJson, ...info } = revision;
  try {
    return { info, data: JSON.parse(documentJson) as unknown };
  } catch {
    throw badResponse(command);
  }
}

const textEncoder = new TextEncoder();

/**
 * Corpo binário de import_asset (ver src-tauri/src/commands.rs):
 * [tamanho do JSON, u32 little-endian][JSON dos metadados][bytes da imagem].
 */
export function encodeAssetBody(input: NewAssetInput): Uint8Array {
  const meta = textEncoder.encode(
    JSON.stringify({
      projectId: input.projectId,
      assetId: input.assetId,
      fileName: input.fileName,
      widthPx: input.widthPx,
      heightPx: input.heightPx,
    }),
  );
  const body = new Uint8Array(4 + meta.length + input.bytes.length);
  new DataView(body.buffer).setUint32(0, meta.length, true);
  body.set(meta, 4);
  body.set(input.bytes, 4 + meta.length);
  return body;
}

/** Projetos no disco, pelos comandos do processo nativo. Tudo o que volta é validado. */
export class TauriProjectRepository implements ProjectRepository {
  readonly persistent = true;

  listProjects(): Promise<ProjectSummary[]> {
    return call(z.array(projectSummarySchema), 'list_projects');
  }

  createProject(name: string, document: ProjectDocument): Promise<ProjectSummary> {
    return call(projectSummarySchema, 'create_project', {
      id: document.id,
      name,
      documentJson: JSON.stringify(document),
    });
  }

  async openProject(id: Id): Promise<OpenedProject> {
    const opened = await call(openedSchema, 'open_project', { id });
    return { project: opened.project, revision: toStoredRevision(opened.revision, 'open_project') };
  }

  renameProject(id: Id, name: string): Promise<ProjectSummary> {
    return call(projectSummarySchema, 'rename_project', { id, name });
  }

  duplicateProject(
    sourceId: Id,
    newName: string,
    document: ProjectDocument,
  ): Promise<ProjectSummary> {
    return call(projectSummarySchema, 'duplicate_project', {
      sourceId,
      newId: document.id,
      newName,
      documentJson: JSON.stringify(document),
    });
  }

  async deleteProject(id: Id): Promise<void> {
    await call(z.null(), 'delete_project', { id });
  }

  saveDocument(document: ProjectDocument, kind: RevisionKind): Promise<RevisionInfo> {
    return call(revisionInfoSchema, 'save_document', {
      projectId: document.id,
      kind,
      documentJson: JSON.stringify(document),
    });
  }

  listRevisions(projectId: Id): Promise<RevisionInfo[]> {
    return call(z.array(revisionInfoSchema), 'list_revisions', { projectId });
  }

  async loadRevision(projectId: Id, revisionId: number): Promise<StoredRevision> {
    const revision = await call(revisionSchema, 'load_revision', { projectId, revisionId });
    return toStoredRevision(revision, 'load_revision');
  }

  importAsset(input: NewAssetInput): Promise<AssetInfo> {
    return call(assetInfoSchema, 'import_asset', encodeAssetBody(input));
  }

  listAssets(projectId: Id): Promise<AssetInfo[]> {
    return call(z.array(assetInfoSchema), 'list_assets', { projectId });
  }

  async readAsset(projectId: Id, assetId: Id): Promise<Uint8Array> {
    const buffer = await call(z.instanceof(ArrayBuffer), 'read_asset', { projectId, assetId });
    return new Uint8Array(buffer);
  }
}
