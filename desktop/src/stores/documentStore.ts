import { create } from 'zustand';
import { createEmptyDocument, type ProjectDocument } from '@/domain/model/document';

/**
 * Documento aberto no editor. Por enquanto só leitura; as alterações entram
 * via comandos com desfazer/refazer na tarefa 2.1.
 */
interface DocumentState {
  document: ProjectDocument;
}

export const useDocumentStore = create<DocumentState>()(() => ({
  document: createEmptyDocument(),
}));
