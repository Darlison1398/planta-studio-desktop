import { create } from 'zustand';
import type { Id } from '@/domain/model/primitives';

/**
 * Elementos selecionados (estado de interface; não entra no histórico nem no arquivo).
 * Pode conter ids que deixaram de existir (ex.: após desfazer); quem lê usa
 * `useSelection`, que filtra pelo documento atual.
 */
interface SelectionState {
  selectedIds: Id[];
  setSelection: (ids: Id[]) => void;
  /** Adiciona se não estiver selecionado; remove se estiver. */
  toggle: (id: Id) => void;
  add: (ids: Id[]) => void;
  clear: () => void;
}

export const useSelectionStore = create<SelectionState>()((set) => ({
  selectedIds: [],
  setSelection: (ids) => {
    set({ selectedIds: [...new Set(ids)] });
  },
  toggle: (id) => {
    set((s) => ({
      selectedIds: s.selectedIds.includes(id)
        ? s.selectedIds.filter((x) => x !== id)
        : [...s.selectedIds, id],
    }));
  },
  add: (ids) => {
    set((s) => ({ selectedIds: [...new Set([...s.selectedIds, ...ids])] }));
  },
  clear: () => {
    set((s) => (s.selectedIds.length ? { selectedIds: [] } : s));
  },
}));
