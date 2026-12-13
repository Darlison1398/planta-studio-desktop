import type { Layer, ProjectDocument } from '../model/document';
import type { ImageElement } from '../model/elements';
import {
  addElement,
  addLayerOnTop,
  removeElements,
  setElementGeometry,
  type GeometryChange,
} from '../model/operations';
import type { Id } from '../model/primitives';

/**
 * Tipos de operação do editor. Cada um vira uma entrada no histórico.
 * Novos tipos entram com as tarefas que os implementam (WallCreated na 4.1…).
 */
export type CommandType =
  'ImageImported' | 'ElementMoved' | 'ElementResized' | 'ElementRotated' | 'ElementRemoved';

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
