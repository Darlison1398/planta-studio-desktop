import type { ProjectDocument } from '../model/document';
import type { Id } from '../model/primitives';
import type {
  AssetInfo,
  ProjectSummary,
  RevisionInfo,
  RevisionKind,
  StoredRevision,
} from '../persistence/records';

export type RepositoryErrorCode =
  | 'not_found'
  | 'invalid'
  | 'conflict'
  | 'db'
  | 'io'
  /** O processo nativo respondeu algo fora do formato esperado. */
  | 'invalid_response'
  | 'unknown';

/** Falha de persistência, com mensagem pronta para o usuário. */
export class RepositoryError extends Error {
  constructor(
    readonly code: RepositoryErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}

export interface NewAssetInput {
  projectId: Id;
  /** Id proposto; se o mesmo conteúdo já existe no projeto, vale o id do existente. */
  assetId: Id;
  fileName: string;
  widthPx: number;
  heightPx: number;
  bytes: Uint8Array;
}

export interface OpenedProject {
  project: ProjectSummary;
  revision: StoredRevision;
}

/**
 * Onde os projetos ficam guardados. A interface do editor só conhece esta porta; as
 * implementações são TauriProjectRepository (disco) e InMemoryProjectRepository (testes e
 * modo navegador). Todas as falhas são RepositoryError.
 */
export interface ProjectRepository {
  /** false quando nada sobrevive ao fechar o app (modo navegador). */
  readonly persistent: boolean;

  /** Do aberto (ou alterado) mais recentemente para o mais antigo. */
  listProjects(): Promise<ProjectSummary[]>;
  /** O id do projeto é o id do documento, que vira a primeira revisão (manual). */
  createProject(name: string, document: ProjectDocument): Promise<ProjectSummary>;
  /** Marca como aberto agora e devolve a revisão mais recente. */
  openProject(id: Id): Promise<OpenedProject>;
  renameProject(id: Id, name: string): Promise<ProjectSummary>;
  /** `document` já traz o id novo; os assets são copiados com os mesmos ids. */
  duplicateProject(
    sourceId: Id,
    newName: string,
    document: ProjectDocument,
  ): Promise<ProjectSummary>;
  deleteProject(id: Id): Promise<void>;

  /** Grava o documento como nova revisão do projeto `document.id`. */
  saveDocument(document: ProjectDocument, kind: RevisionKind): Promise<RevisionInfo>;
  /** Da mais recente para a mais antiga. */
  listRevisions(projectId: Id): Promise<RevisionInfo[]>;
  loadRevision(projectId: Id, revisionId: number): Promise<StoredRevision>;

  importAsset(input: NewAssetInput): Promise<AssetInfo>;
  listAssets(projectId: Id): Promise<AssetInfo[]>;
  readAsset(projectId: Id, assetId: Id): Promise<Uint8Array>;
}
