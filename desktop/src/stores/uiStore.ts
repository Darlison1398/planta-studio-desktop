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
  isShortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  /** Painel do assistente de visão (docs/vision.md). */
  isAssistantOpen: boolean;
  setAssistantOpen: (open: boolean) => void;
  /** Planta 2D (canvas) ou vista 3D (docs/3d.md). */
  view: View;
  setView: (view: View) => void;
  /** Ferramenta ativa no canvas. */
  tool: Tool;
  setTool: (tool: Tool) => void;
}

export type View = '2d' | '3d';

export type Tool =
  'select' | 'wall' | 'door' | 'window' | 'room' | 'dimension' | 'furniture' | 'calibrate';

export const useUiStore = create<UiState>()((set) => ({
  isInspectorOpen: true,
  toggleInspector: () => {
    set((state) => ({ isInspectorOpen: !state.isInspectorOpen }));
  },
  keepAspectRatio: true,
  toggleKeepAspectRatio: () => {
    set((state) => ({ keepAspectRatio: !state.keepAspectRatio }));
  },
  isShortcutsOpen: false,
  setShortcutsOpen: (open) => {
    set({ isShortcutsOpen: open });
  },
  isAssistantOpen: false,
  setAssistantOpen: (open) => {
    set({ isAssistantOpen: open });
  },
  view: '2d',
  setView: (view) => {
    set({ view });
  },
  tool: 'select',
  setTool: (tool) => {
    set({ tool });
  },
}));
