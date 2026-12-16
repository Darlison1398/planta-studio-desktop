import { openExportDialog } from '@/features/export/exportImage';
import { openSheetDialog } from '@/features/sheet/sheetStore';
import { selectedImageId, startCalibration } from '../tools/calibrate/calibrateTool';
import { allSelectable, contentBounds } from '@/domain/model/queries';
import { saveProject } from '@/features/projects/projectActions';
import { isTextInput } from '@/lib/dom';
import { useDocumentStore } from '@/stores/documentStore';
import { useProjectStore } from '@/stores/projectStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useUiStore, type Tool } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import {
  canReorderSelection,
  deleteSelection,
  duplicateSelection,
  flipSelectedOpenings,
  nudgeSelection,
  reorderSelection,
  selectedDoorIds,
  mirrorSelectedFurniture,
  selectedFurnitureIds,
} from '../selection/editSelection';
import { getSelection } from '../selection/useSelection';
import { MAX_SCALE, MIN_SCALE } from '../viewport/viewport';
import { formatCombo, type KeyCombo, type KeyEventLike } from './keys';

export type ActionGroup =
  'Arquivo' | 'Ferramentas' | 'Edição' | 'Seleção' | 'Organização' | 'Visualização' | 'Ajuda';

/**
 * Ação do editor: a mesma definição alimenta o teclado, o menu de contexto e a
 * janela de atalhos. `run` recebe o evento de teclado quando vem do teclado.
 */
export interface EditorAction {
  id: string;
  label: string;
  group: ActionGroup;
  keys: KeyCombo[];
  /** Texto do atalho quando a lista de teclas não se resume bem (ex.: setas). */
  keysLabel?: string;
  run: (event?: KeyEventLike) => void;
  isEnabled?: () => boolean;
  /** Aceita repetição ao segurar a tecla. */
  repeat?: boolean;
  /** Funciona também com o foco num campo de texto (ex.: Ctrl+S). */
  inTextInput?: boolean;
  /**
   * Funciona na vista 3D. As demais agem sobre a planta e ficam desligadas lá; as ferramentas
   * voltam para a planta.
   */
  in3d?: boolean;
}

const hasSelection = () => getSelection().length > 0;
const doc = () => useDocumentStore.getState().document;
const viewport = () => useViewportStore.getState();

const ARROWS: Record<string, [-1 | 0 | 1, -1 | 0 | 1]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/** Troca a ferramenta ativa. Ferramentas de desenho começam sem seleção. */
export function selectTool(tool: Tool) {
  if (tool !== 'select') useSelectionStore.getState().clear();
  useUiStore.getState().setView('2d');
  useUiStore.getState().setTool(tool);
}

/** Alterna entre a planta e a vista 3D. Entrar no 3D sai de ferramentas de desenho. */
export function toggleView() {
  const ui = useUiStore.getState();
  if (ui.view === '3d') {
    ui.setView('2d');
    return;
  }
  if (ui.tool !== 'select') ui.setTool('select');
  ui.setView('3d');
}

export const editorActions: EditorAction[] = [
  {
    id: 'export-image',
    in3d: true,
    label: 'Exportar imagem',
    group: 'Arquivo',
    keys: [{ code: 'KeyE', ctrl: true }],
    run: () => {
      openExportDialog();
    },
  },
  {
    id: 'export-pdf',
    in3d: true,
    label: 'Exportar PDF (prancha)',
    group: 'Arquivo',
    keys: [{ code: 'KeyP', ctrl: true }],
    run: () => {
      openSheetDialog();
    },
  },
  {
    id: 'save',
    in3d: true,
    label: 'Salvar',
    group: 'Arquivo',
    keys: [{ code: 'KeyS', ctrl: true }],
    run: () => {
      // Sair do campo confirma o que estava sendo digitado antes de gravar.
      const active = document.activeElement;
      if (isTextInput(active) && active instanceof HTMLElement) active.blur();
      void saveProject('manual');
    },
    isEnabled: () => {
      return useProjectStore.getState().project !== null;
    },
    inTextInput: true,
  },
  {
    id: 'tool-select',
    in3d: true,
    label: 'Ferramenta Selecionar',
    group: 'Ferramentas',
    keys: [{ code: 'KeyV' }],
    run: () => {
      selectTool('select');
    },
  },
  {
    id: 'tool-wall',
    in3d: true,
    label: 'Ferramenta Parede',
    group: 'Ferramentas',
    keys: [{ code: 'KeyW' }],
    run: () => {
      selectTool('wall');
    },
  },
  {
    id: 'tool-door',
    in3d: true,
    label: 'Ferramenta Porta',
    group: 'Ferramentas',
    keys: [{ code: 'KeyD' }],
    run: () => {
      selectTool('door');
    },
  },
  {
    id: 'tool-window',
    in3d: true,
    label: 'Ferramenta Janela',
    group: 'Ferramentas',
    keys: [{ code: 'KeyJ' }],
    run: () => {
      selectTool('window');
    },
  },
  {
    id: 'tool-room',
    in3d: true,
    label: 'Ferramenta Ambiente',
    group: 'Ferramentas',
    keys: [{ code: 'KeyA' }],
    run: () => {
      selectTool('room');
    },
  },
  {
    id: 'tool-dimension',
    in3d: true,
    label: 'Ferramenta Cota',
    group: 'Ferramentas',
    keys: [{ code: 'KeyM' }],
    run: () => {
      selectTool('dimension');
    },
  },
  {
    id: 'tool-furniture',
    in3d: true,
    label: 'Ferramenta Móveis',
    group: 'Ferramentas',
    keys: [{ code: 'KeyB' }],
    run: () => {
      selectTool('furniture');
    },
  },
  {
    id: 'calibrate-image',
    label: 'Calibrar escala da imagem',
    group: 'Edição',
    keys: [],
    isEnabled: () => selectedImageId() !== null,
    run: () => {
      startCalibration();
    },
  },
  {
    id: 'opening-flip-swing',
    label: 'Inverter porta / espelhar móvel',
    group: 'Edição',
    keys: [{ code: 'KeyF' }],
    isEnabled: () => selectedDoorIds().length > 0 || selectedFurnitureIds().length > 0,
    run: () => {
      flipSelectedOpenings('swing');
      mirrorSelectedFurniture();
    },
  },
  {
    id: 'opening-flip-hinge',
    label: 'Inverter dobradiça',
    group: 'Edição',
    keys: [{ code: 'KeyF', shift: true }],
    isEnabled: () => selectedDoorIds().length > 0,
    run: () => {
      flipSelectedOpenings('hinge');
    },
  },
  {
    id: 'undo',
    in3d: true,
    label: 'Desfazer',
    group: 'Edição',
    keys: [{ code: 'KeyZ', ctrl: true }],
    run: () => {
      useDocumentStore.getState().undo();
    },
    isEnabled: () => useDocumentStore.getState().past.length > 0,
    repeat: true,
  },
  {
    id: 'redo',
    in3d: true,
    label: 'Refazer',
    group: 'Edição',
    keys: [
      { code: 'KeyZ', ctrl: true, shift: true },
      { code: 'KeyY', ctrl: true },
    ],
    run: () => {
      useDocumentStore.getState().redo();
    },
    isEnabled: () => useDocumentStore.getState().future.length > 0,
    repeat: true,
  },
  {
    id: 'duplicate',
    label: 'Duplicar',
    group: 'Edição',
    keys: [{ code: 'KeyD', ctrl: true }],
    run: duplicateSelection,
    isEnabled: hasSelection,
  },
  {
    id: 'delete',
    label: 'Apagar',
    group: 'Edição',
    keys: [{ key: 'Delete' }, { key: 'Backspace' }],
    run: deleteSelection,
    isEnabled: hasSelection,
  },
  {
    id: 'nudge',
    label: 'Deslocar um passo da grade (Shift: 10×)',
    group: 'Edição',
    keys: Object.keys(ARROWS).map((code) => ({ code, shift: 'any' as const })),
    keysLabel: '↑ ↓ ← →',
    run: (event) => {
      const direction = event && ARROWS[event.code];
      if (direction) nudgeSelection(direction[0], direction[1], event.shiftKey);
    },
    isEnabled: hasSelection,
    repeat: true,
  },
  {
    id: 'select-all',
    label: 'Selecionar tudo',
    group: 'Seleção',
    keys: [{ code: 'KeyA', ctrl: true }],
    run: () => {
      useSelectionStore.getState().setSelection(allSelectable(doc()));
    },
  },
  {
    id: 'clear-selection',
    label: 'Limpar seleção',
    group: 'Seleção',
    keys: [{ key: 'Escape' }],
    run: () => {
      useSelectionStore.getState().clear();
    },
    isEnabled: hasSelection,
  },
  {
    id: 'bring-forward',
    label: 'Trazer para frente',
    group: 'Organização',
    keys: [{ key: ']', ctrl: true, shift: 'any' }],
    run: () => {
      reorderSelection(1);
    },
    isEnabled: () => canReorderSelection(1),
  },
  {
    id: 'send-backward',
    label: 'Enviar para trás',
    group: 'Organização',
    keys: [{ key: '[', ctrl: true, shift: 'any' }],
    run: () => {
      reorderSelection(-1);
    },
    isEnabled: () => canReorderSelection(-1),
  },
  {
    id: 'toggle-3d',
    label: 'Alternar planta / vista 3D',
    group: 'Visualização',
    keys: [{ code: 'Digit3', ctrl: true }],
    run: toggleView,
    in3d: true,
  },
  {
    id: 'zoom-in',
    label: 'Aumentar zoom',
    group: 'Visualização',
    keys: [
      { key: '=', ctrl: true, shift: 'any' },
      { key: '+', ctrl: true, shift: 'any' },
    ],
    run: () => {
      viewport().zoomStep(1);
    },
    isEnabled: () => viewport().viewport.scale < MAX_SCALE,
    repeat: true,
  },
  {
    id: 'zoom-out',
    label: 'Diminuir zoom',
    group: 'Visualização',
    keys: [{ key: '-', ctrl: true }],
    run: () => {
      viewport().zoomStep(-1);
    },
    isEnabled: () => viewport().viewport.scale > MIN_SCALE,
    repeat: true,
  },
  {
    id: 'zoom-reset',
    label: 'Zoom 100% com a origem no centro',
    group: 'Visualização',
    keys: [{ code: 'Digit0', ctrl: true }],
    run: () => {
      viewport().resetView();
    },
  },
  {
    id: 'fit-all',
    label: 'Enquadrar tudo',
    group: 'Visualização',
    keys: [{ code: 'Digit1', shift: true }],
    run: () => {
      const bounds = contentBounds(doc());
      if (bounds) viewport().fitRect(bounds);
      else viewport().resetView();
    },
  },
  {
    id: 'fit-selection',
    label: 'Enquadrar seleção',
    group: 'Visualização',
    keys: [{ code: 'Digit2', shift: true }],
    run: () => {
      const bounds = contentBounds(doc(), getSelection());
      if (bounds) viewport().fitRect(bounds);
    },
    isEnabled: hasSelection,
  },
  {
    id: 'shortcuts',
    in3d: true,
    label: 'Atalhos de teclado',
    group: 'Ajuda',
    keys: [{ key: '?', shift: 'any' }],
    run: () => {
      useUiStore.getState().setShortcutsOpen(true);
    },
  },
];

export function getAction(id: string): EditorAction {
  const action = editorActions.find((a) => a.id === id);
  if (!action) throw new Error(`Ação desconhecida: ${id}`);
  return action;
}

export function isActionEnabled(action: EditorAction): boolean {
  if (useUiStore.getState().view === '3d' && !action.in3d) return false;
  return action.isEnabled?.() ?? true;
}

/** Texto do atalho para menus e ajuda: "Ctrl+Shift+Z / Ctrl+Y". */
export function shortcutText(action: EditorAction): string {
  return action.keysLabel ?? action.keys.map(formatCombo).join(' / ');
}
