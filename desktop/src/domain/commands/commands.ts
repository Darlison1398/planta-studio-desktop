import type { DocumentSettings, Layer, ProjectDocument } from '../model/document';
import type { Element, ImageElement } from '../model/elements';
import {
  addElement,
  addLayerOnTop,
  moveLayer,
  removeElements,
  removeLayer,
  setElementGeometry,
  updateElement,
  updateLayer,
  updateSettings,
  type GeometryChange,
} from '../model/operations';
import type { Id } from '../model/primitives';

/**
 * Tipos de operação do editor. Cada um vira uma entrada no histórico.
 * Novos tipos entram com as tarefas que os implementam (WallCreated na 4.1…).
 */
export type CommandType =
  | 'ImageImported'
  | 'ElementMoved'
  | 'ElementResized'
  | 'ElementRotated'
  | 'ElementRemoved'
  | 'ElementRenamed'
  | 'ElementOpacityChanged'
  | 'LayerRenamed'
  | 'LayerVisibilityChanged'
  | 'LayerLockChanged'
  | 'LayerMoved'
  | 'LayerRemoved'
  | 'SettingsChanged';

/**
 * Uma alteração do documento com nome. `run` altera um rascunho do documento
 * (ver model/operations.ts); quem executa calcula o que mudou para desfazer/refazer.
 */
export interface Command {
  type: CommandType;
  /** Texto exibido ao usuário, ex.: "Importar planta.png". */
  label: string;
  run: (draft: ProjectDocument) => void;
}

/** Importação de imagem: camada própria no topo, contendo a imagem. */
export function imageImported(layer: Layer, image: ImageElement): Command {
  return {
    type: 'ImageImported',
    label: `Importar ${image.name ?? 'imagem'}`,
    run: (draft) => {
      addLayerOnTop(draft, layer);
      addElement(draft, image);
    },
  };
}

const GEOMETRY_VERBS = {
  ElementMoved: 'Mover',
  ElementResized: 'Redimensionar',
  ElementRotated: 'Girar',
} as const;

/**
 * Mudança de geometria de um ou mais elementos, desfeita como uma unidade.
 * `subject` descreve os elementos no rótulo (ex.: "planta.png", "3 elementos").
 */
export function elementsGeometryChanged(
  type: keyof typeof GEOMETRY_VERBS,
  changes: readonly GeometryChange[],
  subject: string,
): Command {
  return {
    type,
    label: `${GEOMETRY_VERBS[type]} ${subject}`,
    run: (draft) => {
      for (const change of changes) setElementGeometry(draft, change);
    },
  };
}

export function elementsRemoved(ids: readonly Id[], subject: string): Command {
  return {
    type: 'ElementRemoved',
    label: `Apagar ${subject}`,
    run: (draft) => {
      removeElements(draft, ids);
    },
  };
}

export function elementRenamed(element: Element, name: string): Command {
  return {
    type: 'ElementRenamed',
    label: `Renomear ${element.name ?? 'elemento'}`,
    run: (draft) => {
      updateElement(draft, element.id, { name });
    },
  };
}

export function elementOpacityChanged(element: Element, opacity: number): Command {
  return {
    type: 'ElementOpacityChanged',
    label: `Opacidade de ${element.name ?? 'elemento'}`,
    run: (draft) => {
      updateElement(draft, element.id, { opacity });
    },
  };
}

export function layerRenamed(layer: Layer, name: string): Command {
  return {
    type: 'LayerRenamed',
    label: `Renomear camada ${layer.name}`,
    run: (draft) => {
      updateLayer(draft, layer.id, { name });
    },
  };
}

export function layerVisibilityChanged(layer: Layer, visible: boolean): Command {
  return {
    type: 'LayerVisibilityChanged',
    label: `${visible ? 'Mostrar' : 'Ocultar'} camada ${layer.name}`,
    run: (draft) => {
      updateLayer(draft, layer.id, { visible });
    },
  };
}

export function layerLockChanged(layer: Layer, locked: boolean): Command {
  return {
    type: 'LayerLockChanged',
    label: `${locked ? 'Bloquear' : 'Desbloquear'} camada ${layer.name}`,
    run: (draft) => {
      updateLayer(draft, layer.id, { locked });
    },
  };
}

/** Sobe (+1, em direção ao topo) ou desce (-1) a camada uma posição. */
export function layerMoved(layer: Layer, currentIndex: number, direction: 1 | -1): Command {
  return {
    type: 'LayerMoved',
    label: `${direction === 1 ? 'Subir' : 'Descer'} camada ${layer.name}`,
    run: (draft) => {
      moveLayer(draft, layer.id, currentIndex + direction);
    },
  };
}

export function layerRemoved(layer: Layer): Command {
  return {
    type: 'LayerRemoved',
    label: `Apagar camada ${layer.name}`,
    run: (draft) => {
      removeLayer(draft, layer.id);
    },
  };
}

export function settingsChanged(patch: Partial<DocumentSettings>, label: string): Command {
  return {
    type: 'SettingsChanged',
    label,
    run: (draft) => {
      updateSettings(draft, patch);
    },
  };
}
