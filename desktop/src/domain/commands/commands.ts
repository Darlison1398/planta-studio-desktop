import type { Layer, ProjectDocument } from '../model/document';
import type { ImageElement } from '../model/elements';
import { addElement, addLayerOnTop } from '../model/operations';

/**
 * Tipos de operação do editor. Cada um vira uma entrada no histórico.
 * Novos tipos entram com as tarefas que os implementam
 * (ElementMoved, ElementResized, ElementRotated e ElementRemoved na 2.2, WallCreated na 4.1…).
 */
export type CommandType = 'ImageImported';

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
