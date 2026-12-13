import { create } from 'zustand';
import { createEmptyDocument, type Layer, type ProjectDocument } from '@/domain/model/document';
import type { Element } from '@/domain/model/elements';
import { addElement, addLayerOnTop } from '@/domain/model/operations';

/**
 * Documento aberto no editor. As ações aplicam operações puras do domínio;
 * na tarefa 2.1 passam a gerar comandos com desfazer/refazer.
 */
interface DocumentState {
  document: ProjectDocument;
  /** Cria uma camada no topo contendo o elemento (ex.: imagem importada). */
  addLayerWithElement: (layer: Layer, element: Element) => void;
}

export const useDocumentStore = create<DocumentState>()((set) => ({
  document: createEmptyDocument(),
  addLayerWithElement: (layer, element) => {
    set((state) => ({ document: addElement(addLayerOnTop(state.document, layer), element) }));
  },
}));
