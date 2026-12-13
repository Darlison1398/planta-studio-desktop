import { create } from 'zustand';

/**
 * Estado da interface (não faz parte do documento e não é salvo no projeto).
 */
interface UiState {
  isInspectorOpen: boolean;
  toggleInspector: () => void;
}

export const useUiStore = create<UiState>()((set) => ({
  isInspectorOpen: true,
  toggleInspector: () => {
    set((state) => ({ isInspectorOpen: !state.isInspectorOpen }));
  },
}));
