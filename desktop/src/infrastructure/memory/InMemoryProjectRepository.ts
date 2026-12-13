import {
  detectImageMime,
  validateImageDimensions,
  validateImageFileSize,
} from '@/domain/images/imageFile';
import type { ProjectDocument } from '@/domain/model/document';
import { idSchema, type Id } from '@/domain/model/primitives';
import {
  MAX_AUTO_REVISIONS,
  validateProjectName,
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
} from '@/domain/ports/ProjectRepository';

interface StoredProject {
  summary: ProjectSummary;
  /** Documento guardado como texto, como no banco: sem compartilhar objetos com quem salvou. */
  revisions: { info: RevisionInfo; json: string }[];
  assets: Map<Id, { info: AssetInfo; bytes: Uint8Array }>;
}

const invalid = (message: string) => new RepositoryError('invalid', message);

function checkId(id: string): Id {
  if (!idSchema.safeParse(id).success) throw invalid(`Id inválido: ${id.slice(0, 40)}`);
  return id;
}

function checkName(name: string): string {
  const result = validateProjectName(name);
  if (!result.ok) throw invalid(result.error);
  return result.value;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Executa `fn` como operação assíncrona: exceções viram Promise rejeitada. */
function run<T>(fn: () => T): Promise<T> {
  try {
    return Promise.resolve(fn());
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

/**
 * Repositório em memória com as mesmas regras do processo nativo (validações, retenção de
 * revisões, deduplicação de imagens). Usado nos testes e no modo navegador, onde nada é
 * gravado em disco. Os testes de contrato garantem o mesmo comportamento observável.
 */
export class InMemoryProjectRepository implements ProjectRepository {
  readonly persistent = false;
  private readonly projects = new Map<Id, StoredProject>();
  private nextRevisionId = 1;

  constructor(private readonly now: () => string = () => new Date().toISOString()) {}

  private get(id: Id): StoredProject {
    const project = this.projects.get(checkId(id));
    if (!project) throw new RepositoryError('not_found', `Projeto não encontrado: ${id}`);
    return project;
  }

  private addRevision(
    project: StoredProject,
    document: ProjectDocument,
    kind: RevisionKind,
    savedAt: string,
  ): RevisionInfo {
    if (document.id !== project.summary.id) {
      throw invalid('O documento não pertence a este projeto');
    }
    const info: RevisionInfo = {
      id: this.nextRevisionId++,
      projectId: project.summary.id,
      schemaVersion: document.schemaVersion,
      kind,
      savedAt,
    };
    project.revisions.push({ info, json: JSON.stringify(document) });
    return { ...info };
  }

  listProjects(): Promise<ProjectSummary[]> {
    return run(() =>
      [...this.projects.values()]
        .map((p) => ({ ...p.summary }))
        .sort((a, b) => {
          const byTime = (b.openedAt ?? b.updatedAt).localeCompare(a.openedAt ?? a.updatedAt);
          return byTime !== 0 ? byTime : a.name.localeCompare(b.name);
        }),
    );
  }

  createProject(name: string, document: ProjectDocument): Promise<ProjectSummary> {
    return run(() => {
      const id = checkId(document.id);
      const validName = checkName(name);
      if (this.projects.has(id)) {
        throw new RepositoryError('conflict', `Já existe um projeto com o id ${id}`);
      }
      const at = this.now();
      const project: StoredProject = {
        summary: { id, name: validName, createdAt: at, updatedAt: at, openedAt: at },
        revisions: [],
        assets: new Map(),
      };
      this.addRevision(project, document, 'manual', at);
      this.projects.set(id, project);
      return { ...project.summary };
    });
  }

  openProject(id: Id): Promise<OpenedProject> {
    return run(() => {
      const project = this.get(id);
      const latest = project.revisions.at(-1);
      if (!latest)
        throw new RepositoryError('not_found', 'O projeto não tem nenhuma revisão salva');
      project.summary.openedAt = this.now();
      return {
        project: { ...project.summary },
        revision: { info: { ...latest.info }, data: JSON.parse(latest.json) as unknown },
      };
    });
  }

  renameProject(id: Id, name: string): Promise<ProjectSummary> {
    return run(() => {
      const project = this.get(id);
      project.summary.name = checkName(name);
      project.summary.updatedAt = this.now();
      return { ...project.summary };
    });
  }

  async duplicateProject(
    sourceId: Id,
    newName: string,
    document: ProjectDocument,
  ): Promise<ProjectSummary> {
    const source = this.get(sourceId);
    const created = await this.createProject(newName, document);
    const copy = this.get(created.id);
    for (const [assetId, asset] of source.assets) {
      copy.assets.set(assetId, {
        info: { ...asset.info, projectId: created.id },
        bytes: asset.bytes.slice(),
      });
    }
    return created;
  }

  deleteProject(id: Id): Promise<void> {
    return run(() => {
      this.get(id);
      this.projects.delete(id);
    });
  }

  saveDocument(document: ProjectDocument, kind: RevisionKind): Promise<RevisionInfo> {
    return run(() => {
      const project = this.get(document.id);
      const at = this.now();
      const info = this.addRevision(project, document, kind, at);
      project.summary.updatedAt = at;
      if (kind === 'auto') {
        const autos = project.revisions.filter((r) => r.info.kind === 'auto');
        const drop = new Set(autos.slice(0, -MAX_AUTO_REVISIONS).map((r) => r.info.id));
        project.revisions = project.revisions.filter((r) => !drop.has(r.info.id));
      }
      return info;
    });
  }

  listRevisions(projectId: Id): Promise<RevisionInfo[]> {
    return run(() =>
      this.get(projectId)
        .revisions.map((r) => ({ ...r.info }))
        .reverse(),
    );
  }

  loadRevision(projectId: Id, revisionId: number): Promise<StoredRevision> {
    return run(() => {
      const revision = this.get(projectId).revisions.find((r) => r.info.id === revisionId);
      if (!revision) {
        throw new RepositoryError('not_found', `Revisão não encontrada: ${String(revisionId)}`);
      }
      return { info: { ...revision.info }, data: JSON.parse(revision.json) as unknown };
    });
  }

  async importAsset(input: NewAssetInput): Promise<AssetInfo> {
    checkId(input.assetId);
    const fileName = input.fileName.trim();
    if (fileName.length === 0 || Array.from(fileName).length > 255) {
      throw invalid('Nome de arquivo inválido');
    }
    const size = validateImageFileSize(input.bytes.length);
    if (!size.ok) throw invalid(size.error);
    const mime = detectImageMime(input.bytes);
    if (!mime) throw invalid('Formato não suportado: use PNG, JPEG ou WEBP');
    const dims = validateImageDimensions(input.widthPx, input.heightPx);
    if (!dims.ok) throw invalid(dims.error);
    const project = this.get(input.projectId);

    const sha256 = await sha256Hex(input.bytes);
    const existing = [...project.assets.values()].find((a) => a.info.sha256 === sha256);
    if (existing) return { ...existing.info };
    if (project.assets.has(input.assetId)) {
      throw new RepositoryError('conflict', `Já existe um asset com o id ${input.assetId}`);
    }
    const info: AssetInfo = {
      id: input.assetId,
      projectId: input.projectId,
      sha256,
      mime,
      fileName,
      sizeBytes: input.bytes.length,
      widthPx: input.widthPx,
      heightPx: input.heightPx,
      createdAt: this.now(),
    };
    project.assets.set(info.id, { info, bytes: input.bytes.slice() });
    return { ...info };
  }

  listAssets(projectId: Id): Promise<AssetInfo[]> {
    return run(() => [...this.get(projectId).assets.values()].map((a) => ({ ...a.info })));
  }

  readAsset(projectId: Id, assetId: Id): Promise<Uint8Array> {
    return run(() => {
      const asset = this.get(projectId).assets.get(checkId(assetId));
      if (!asset) throw new RepositoryError('not_found', `Imagem não encontrada: ${assetId}`);
      return asset.bytes.slice();
    });
  }
}
