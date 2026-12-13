import { create } from 'zustand';
import type { ProjectDocument } from '@/domain/model/document';
import type { ProjectSummary } from '@/domain/persistence/records';
import { useDocumentStore } from './documentStore';

export type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; at: string }
  | { kind: 'error'; message: string };

/** Projeto aberto e estado da gravação. Quem fala com o repositório é features/projects. */
interface ProjectState {
  /** null = tela inicial. */
  project: ProjectSummary | null;
  /** O documento como estava na última gravação (ou ao abrir): base do "não salvo". */
  savedDocument: ProjectDocument | null;
  saveStatus: SaveStatus;
  /** Lista da tela inicial; null enquanto carrega. */
  projects: ProjectSummary[] | null;

  setOpened: (project: ProjectSummary, document: ProjectDocument) => void;
  setClosed: () => void;
  setSaving: () => void;
  setSaved: (document: ProjectDocument, at: string) => void;
  setSaveError: (message: string) => void;
  setProjects: (projects: ProjectSummary[] | null) => void;
}

export const useProjectStore = create<ProjectState>()((set) => ({
  project: null,
  savedDocument: null,
  saveStatus: { kind: 'idle' },
  projects: null,

  setOpened: (project, document) => {
    set({ project, savedDocument: document, saveStatus: { kind: 'idle' } });
  },
  setClosed: () => {
    set({ project: null, savedDocument: null, saveStatus: { kind: 'idle' } });
  },
  setSaving: () => {
    set({ saveStatus: { kind: 'saving' } });
  },
  setSaved: (document, at) => {
    set({ savedDocument: document, saveStatus: { kind: 'saved', at } });
  },
  setSaveError: (message) => {
    set({ saveStatus: { kind: 'error', message } });
  },
  setProjects: (projects) => {
    set({ projects });
  },
}));

/**
 * Há alterações desde a última gravação? Compara a identidade do documento (o Immer cria
 * um objeto novo a cada alteração). Desfazer até o estado salvo ainda conta como alterado:
 * é conservador, nunca o contrário.
 */
export function isDirty(): boolean {
  const { project, savedDocument } = useProjectStore.getState();
  return project !== null && useDocumentStore.getState().document !== savedDocument;
}

export function useIsDirty(): boolean {
  const project = useProjectStore((s) => s.project);
  const savedDocument = useProjectStore((s) => s.savedDocument);
  const document = useDocumentStore((s) => s.document);
  return project !== null && document !== savedDocument;
}
