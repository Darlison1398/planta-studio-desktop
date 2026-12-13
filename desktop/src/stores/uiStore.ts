import { create } from 'zustand';

/**
 * Estado da interface (não faz parte do documento e não é salvo no projeto).
 */
interface UiState {
  isInspectorOpen: boolean;
  toggleInspector: () => void;
  /** Ao editar largura ou altura no painel, mantém a proporção do elemento. */
  keepAspectRatio: boolean;
  toggleKeepAspectRatio: () => void;
}

export const useUiStore = create<UiState>()((set) => ({
  isInspectorOpen: true,
  toggleInspector: () => {
    set((state) => ({ isInspectorOpen: !state.isInspectorOpen }));
  },
  keepAspectRatio: true,
  toggleKeepAspectRatio: () => {
    set((state) => ({ keepAspectRatio: !state.keepAspectRatio }));
  },
}));
