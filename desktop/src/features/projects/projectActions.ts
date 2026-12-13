import { documentRestored } from '@/domain/commands/commands';
import { createEmptyDocument, parseDocument, type ProjectDocument } from '@/domain/model/document';
import { createId, type Id } from '@/domain/model/primitives';
import { contentBounds } from '@/domain/model/queries';
import {
  PROJECT_NAME_MAX,
  type ProjectSummary,
  type RevisionInfo,
  type RevisionKind,
  type StoredRevision,
} from '@/domain/persistence/records';
import { RepositoryError } from '@/domain/ports/ProjectRepository';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { isDirty, useProjectStore } from '@/stores/projectStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { projectServices } from './services';

/*
 * Ações de projeto: a ponte entre a interface, o repositório e os stores.
 * Toda falha vira uma notificação para o usuário; as funções devolvem se deu certo.
 */

const repo = () => projectServices().repository;
const notify = (n: Parameters<ReturnType<typeof useNotificationStore.getState>['notify']>[0]) => {
  useNotificationStore.getState().notify(n);
};

function errorMessage(error: unknown): string {
  if (error instanceof RepositoryError) return error.message;
  return error instanceof Error ? error.message : 'Erro inesperado';
}

function fail(title: string, error: unknown): false {
  notify({ kind: 'error', title, description: errorMessage(error) });
  return false;
}

const timeFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function formatDateTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

export async function loadProjectList(): Promise<void> {
  try {
    useProjectStore.getState().setProjects(await repo().listProjects());
  } catch (error) {
    useProjectStore.getState().setProjects([]);
    fail('Não foi possível listar os projetos', error);
  }
}

/** Coloca o documento no editor: histórico vazio, sem seleção, enquadrando o conteúdo. */
function enterEditor(project: ProjectSummary, document: ProjectDocument) {
  useDocumentStore.getState().load(document);
  useSelectionStore.getState().clear();
  useProjectStore.getState().setOpened(project, document);
  useViewportStore.getState().requestFit(contentBounds(document));
}

export async function createProject(name: string): Promise<boolean> {
  const document = createEmptyDocument();
  try {
    const project = await repo().createProject(name, document);
    useAssetStore.getState().clear();
    enterEditor(project, document);
    return true;
  } catch (error) {
    return fail('Não foi possível criar o projeto', error);
  }
}

function parseForProject(projectId: Id, data: unknown) {
  const parsed = parseDocument(data);
  if (parsed.ok && parsed.value.id !== projectId) {
    return { ok: false as const, error: 'O documento pertence a outro projeto.' };
  }
  return parsed;
}

/**
 * A revisão mais recente que for válida. Se a última estiver danificada, tenta as anteriores
 * e informa qual foi usada (`fellBackTo`).
 */
async function loadValidDocument(projectId: Id, latest: StoredRevision) {
  const first = parseForProject(projectId, latest.data);
  if (first.ok) return { document: first.value, fellBackTo: null };
  for (const info of await repo().listRevisions(projectId)) {
    if (info.id === latest.info.id) continue;
    const parsed = parseForProject(projectId, (await repo().loadRevision(projectId, info.id)).data);
    if (parsed.ok) return { document: parsed.value, fellBackTo: info as RevisionInfo | null };
  }
  throw new RepositoryError('invalid', `Nenhuma versão salva pôde ser lida. ${first.error}`);
}

/** Decodifica as imagens do projeto. Devolve quantas falharam (o elemento fica tracejado). */
async function loadAssets(projectId: Id): Promise<number> {
  const { decode } = projectServices();
  const assets = await repo().listAssets(projectId);
  const results = await Promise.allSettled(
    assets.map(async (asset) => {
      const bytes = await repo().readAsset(projectId, asset.id);
      const image = await decode(new Blob([new Uint8Array(bytes)], { type: asset.mime }));
      useAssetStore.getState().registerImage({
        id: asset.id,
        fileName: asset.fileName,
        mime: asset.mime,
        sizeBytes: asset.sizeBytes,
        widthPx: asset.widthPx,
        heightPx: asset.heightPx,
        image,
      });
    }),
  );
  return results.filter((r) => r.status === 'rejected').length;
}

export async function openProject(id: Id): Promise<boolean> {
  try {
    const opened = await repo().openProject(id);
    const { document, fellBackTo } = await loadValidDocument(id, opened.revision);
    useAssetStore.getState().clear();
    const failedImages = await loadAssets(id);
    enterEditor(opened.project, document);
    if (fellBackTo) {
      notify({
        kind: 'error',
        title: 'A última versão salva estava danificada',
        description: `Foi aberta a versão de ${formatDateTime(fellBackTo.savedAt)}.`,
      });
    }
    if (failedImages > 0) {
      notify({
        kind: 'error',
        title: `${String(failedImages)} imagem(ns) não puderam ser carregadas`,
        description: 'Elas aparecem como contorno tracejado no desenho.',
      });
    }
    return true;
  } catch (error) {
    return fail('Não foi possível abrir o projeto', error);
  }
}

let inFlight: Promise<boolean> | null = null;

/**
 * Grava o documento atual como nova revisão. Gravações não se sobrepõem: se uma estiver em
 * curso, espera por ela e grava de novo só se ainda houver alteração (ou se for manual).
 */
export async function saveProject(kind: RevisionKind): Promise<boolean> {
  while (inFlight) {
    const previous = await inFlight;
    if (kind === 'auto' && previous && !isDirty()) return true;
  }
  if (!useProjectStore.getState().project) return false;
  inFlight = writeRevision(kind);
  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

async function writeRevision(kind: RevisionKind): Promise<boolean> {
  const store = useProjectStore.getState();
  const document = useDocumentStore.getState().document;
  store.setSaving();
  try {
    const info = await repo().saveDocument(document, kind);
    useProjectStore.getState().setSaved(document, info.savedAt);
    return true;
  } catch (error) {
    useProjectStore.getState().setSaveError(errorMessage(error));
    return fail('Não foi possível salvar', error);
  }
}

/** Volta à tela inicial, salvando antes se houver alterações. Se salvar falhar, fica no editor. */
export async function closeProject(): Promise<boolean> {
  if (isDirty() && !(await saveProject('auto'))) return false;
  useProjectStore.getState().setClosed();
  useDocumentStore.getState().load(createEmptyDocument());
  useSelectionStore.getState().clear();
  useAssetStore.getState().clear();
  await loadProjectList();
  return true;
}

export async function renameProject(id: Id, name: string): Promise<boolean> {
  try {
    await repo().renameProject(id, name);
    await loadProjectList();
    return true;
  } catch (error) {
    return fail('Não foi possível renomear o projeto', error);
  }
}

const COPY_SUFFIX = ' (cópia)';

export function copyName(name: string): string {
  return name.slice(0, PROJECT_NAME_MAX - COPY_SUFFIX.length) + COPY_SUFFIX;
}

/** Duplica a versão salva mais recente, com imagens. */
export async function duplicateProject(source: ProjectSummary): Promise<boolean> {
  try {
    const [latest] = await repo().listRevisions(source.id);
    if (!latest) throw new RepositoryError('not_found', 'O projeto não tem versão salva');
    const { document } = await loadValidDocument(
      source.id,
      await repo().loadRevision(source.id, latest.id),
    );
    await repo().duplicateProject(source.id, copyName(source.name), {
      ...document,
      id: createId(),
    });
    await loadProjectList();
    return true;
  } catch (error) {
    return fail('Não foi possível duplicar o projeto', error);
  }
}

export async function deleteProject(project: ProjectSummary): Promise<boolean> {
  try {
    await repo().deleteProject(project.id);
    await loadProjectList();
    notify({ kind: 'success', title: `Projeto "${project.name}" excluído` });
    return true;
  } catch (error) {
    return fail('Não foi possível excluir o projeto', error);
  }
}

/** Versões salvas do projeto aberto, da mais recente para a mais antiga. */
export async function listOpenProjectRevisions(): Promise<RevisionInfo[] | null> {
  const project = useProjectStore.getState().project;
  if (!project) return null;
  try {
    return await repo().listRevisions(project.id);
  } catch (error) {
    fail('Não foi possível listar as versões', error);
    return null;
  }
}

/**
 * Traz o conteúdo de uma versão salva para o editor (pode ser desfeito) e grava como versão
 * nova: nada é apagado.
 */
export async function restoreRevision(info: RevisionInfo): Promise<boolean> {
  const project = useProjectStore.getState().project;
  if (!project) return false;
  try {
    const revision = await repo().loadRevision(project.id, info.id);
    const parsed = parseForProject(project.id, revision.data);
    if (!parsed.ok)
      throw new RepositoryError('invalid', `Esta versão está danificada. ${parsed.error}`);
    useSelectionStore.getState().clear();
    useDocumentStore
      .getState()
      .execute(documentRestored(parsed.value, formatDateTime(info.savedAt)));
    if (!(await saveProject('manual'))) return false;
    notify({
      kind: 'success',
      title: `Versão de ${formatDateTime(info.savedAt)} restaurada`,
      description: 'Ctrl+Z desfaz a restauração.',
    });
    return true;
  } catch (error) {
    return fail('Não foi possível restaurar a versão', error);
  }
}
