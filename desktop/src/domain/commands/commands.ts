import type { DocumentSettings, Layer, ProjectDocument } from '../model/document';
import {
  isTransformable,
  type DimensionElement,
  type Element,
  type FurnitureElement,
  type ImageElement,
  type OpeningElement,
  type RoomElement,
} from '../model/elements';
import { addDimension, setDimensionOffset } from '../dimensions/dimensions';
import { addFurniture, updateFurniture, type FurniturePatch } from '../furniture/operations';
import { addRoom, updateRoom, type RoomPatch } from '../rooms/operations';
import { placeOpening, updateOpening, type OpeningPatch } from '../walls/openings';
import {
  duplicateWalls,
  moveNode,
  moveNodes,
  setWallLength,
  updateWalls,
  type NodeDropTarget,
  type WallPatch,
} from '../walls/edit';
import {
  addElement,
  addLayerOnTop,
  insertElementAfter,
  moveElementInLayer,
  moveLayer,
  removeElements,
  removeLayer,
  setElementGeometry,
  updateElement,
  updateLayer,
  updateSettings,
  type GeometryChange,
} from '../model/operations';
import { createId, type Id, type Point } from '../model/primitives';
import { MAX_VIEWS, type SavedView } from '../model/views';
import { drawWall, WallError, type WallEndpoint } from '../walls/operations';
import { createWallsFromSuggestions, type WallSuggestion } from '../vision/detectedWalls';

/**
 * Tipos de operação do editor. Cada um vira uma entrada no histórico.
 * Novos tipos entram com as tarefas que os implementam (WallCreated na 4.1…).
 */
export type CommandType =
  | 'ImageImported'
  | 'ElementMoved'
  | 'ElementResized'
  | 'ElementRotated'
  | 'ImageCalibrated'
  | 'ImageEdited'
  | 'ElementRemoved'
  | 'ElementRenamed'
  | 'ElementOpacityChanged'
  | 'ElementDuplicated'
  | 'ElementReordered'
  | 'DocumentRestored'
  | 'WallDrawn'
  | 'DetectedWallsAccepted'
  | 'WallNodeMoved'
  | 'WallChanged'
  | 'OpeningPlaced'
  | 'OpeningChanged'
  | 'RoomCreated'
  | 'RoomChanged'
  | 'DimensionCreated'
  | 'DimensionChanged'
  | 'FurniturePlaced'
  | 'FurnitureChanged'
  | 'LayerRenamed'
  | 'LayerVisibilityChanged'
  | 'LayerLockChanged'
  | 'LayerMoved'
  | 'LayerRemoved'
  | 'SettingsChanged'
  | 'ViewSaved'
  | 'ViewChanged'
  | 'ViewRemoved';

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

/**
 * Duplica elementos deslocando as cópias por `offset` (mm). Cada cópia fica logo acima do
 * original, na mesma camada; paredes copiadas juntas continuam ligadas entre si. Os ids das
 * cópias são gerados aqui (não em `run`) e devolvidos, para quem chamou selecioná-las.
 */
export function elementsDuplicated(
  elements: readonly Element[],
  offset: Point,
  subject: string,
): { command: Command; copyIds: Id[] } {
  const images = elements.filter(isTransformable);
  const wallIds = elements.filter((e) => e.type === 'wall').map((e) => e.id);
  const wallCopyIds = wallIds.map(() => createId());
  const copies = images.map((original) => ({
    originalId: original.id,
    copy: {
      ...original,
      id: createId(),
      ...(original.name || original.type === 'image'
        ? { name: `${original.name ?? 'elemento'} (cópia)`.slice(0, 200) }
        : {}),
      transform: {
        ...original.transform,
        x: original.transform.x + offset.x,
        y: original.transform.y + offset.y,
      },
    },
  }));
  return {
    copyIds: [...copies.map((c) => c.copy.id), ...wallCopyIds],
    command: {
      type: 'ElementDuplicated',
      label: `Duplicar ${subject}`,
      run: (draft) => {
        for (const { originalId, copy } of copies) insertElementAfter(draft, copy, originalId);
        duplicateWalls(draft, wallIds, wallCopyIds, offset);
      },
    },
  };
}

/**
 * Move a seleção de uma vez: imagens pela nova geometria, paredes deslocando os nós delas
 * (paredes ligadas que não estão na seleção esticam).
 */
export function selectionMoved(input: {
  images: readonly GeometryChange[];
  nodeIds: readonly Id[];
  delta: Point;
  subject: string;
}): Command {
  return {
    type: 'ElementMoved',
    label: `Mover ${input.subject}`,
    run: (draft) => {
      for (const change of input.images) setElementGeometry(draft, change);
      if (input.nodeIds.length > 0) moveNodes(draft, input.nodeIds, input.delta);
    },
  };
}

/** Arrastar um canto de parede: move o nó, ou liga a um nó ou parede onde foi solto. */
export function wallNodeMoved(nodeId: Id, target: NodeDropTarget): Command {
  return {
    type: 'WallNodeMoved',
    label: target.kind === 'point' ? 'Mover canto de parede' : 'Ligar canto de parede',
    run: (draft) => {
      moveNode(draft, nodeId, target);
    },
  };
}

export function wallsChanged(ids: readonly Id[], patch: WallPatch, label: string): Command {
  return {
    type: 'WallChanged',
    label,
    run: (draft) => {
      updateWalls(draft, ids, patch);
    },
  };
}

export function wallLengthChanged(id: Id, lengthMm: number): Command {
  return {
    type: 'WallChanged',
    label: 'Comprimento da parede',
    run: (draft) => {
      setWallLength(draft, id, lengthMm);
    },
  };
}

/** Traz para frente (+1) ou envia para trás (-1) uma posição, dentro de cada camada. */
export function elementsReordered(ids: readonly Id[], direction: 1 | -1, subject: string): Command {
  return {
    type: 'ElementReordered',
    label: `${direction === 1 ? 'Trazer para frente' : 'Enviar para trás'} ${subject}`,
    run: (draft) => {
      // Ordem de processamento evita que um selecionado "pule" outro selecionado.
      const order = draft.layers.flatMap((l) => l.elementIds).filter((id) => ids.includes(id));
      if (direction === 1) order.reverse();
      for (const id of order) moveElementInLayer(draft, id, direction);
    },
  };
}

/**
 * Volta o conteúdo do documento ao de uma versão salva (configurações, camadas, elementos).
 * É um comando como os outros: pode ser desfeito.
 */
export function documentRestored(version: ProjectDocument, when: string): Command {
  return {
    type: 'DocumentRestored',
    label: `Restaurar versão de ${when}`,
    run: (draft) => {
      if (draft.id !== version.id) throw new Error('A versão é de outro projeto');
      draft.settings = structuredClone(version.settings);
      draft.layers = structuredClone(version.layers);
      draft.elements = structuredClone(version.elements);
    },
  };
}

/** Calibra a escala de uma imagem (nova geometria) e a marca como calibrada. */
export function imageCalibrated(change: GeometryChange, subject: string): Command {
  return {
    type: 'ImageCalibrated',
    label: `Calibrar escala de ${subject}`,
    run: (draft) => {
      setElementGeometry(draft, change);
      const image = draft.elements[change.id];
      if (image?.type === 'image') image.calibrated = true;
    },
  };
}

/**
 * Troca o arquivo de uma imagem pelo resultado de uma edição (remover objetos), sem mexer na
 * posição nem na escala. O arquivo importado fica guardado em `originalAssetId`.
 */
export function imageObjectsRemoved(imageId: Id, assetId: Id, subject: string): Command {
  return {
    type: 'ImageEdited',
    label: `Remover objetos de ${subject}`,
    run: (draft) => {
      const image = draft.elements[imageId];
      if (image?.type !== 'image') throw new Error('Imagem não encontrada');
      image.originalAssetId ??= image.assetId;
      image.assetId = assetId;
    },
  };
}

/** Volta a imagem ao arquivo importado, desfazendo todas as remoções de objetos. */
export function imageOriginalRestored(imageId: Id, subject: string): Command {
  return {
    type: 'ImageEdited',
    label: `Voltar ${subject} à original`,
    run: (draft) => {
      const image = draft.elements[imageId];
      if (image?.type !== 'image' || !image.originalAssetId) {
        throw new Error('A imagem não foi editada');
      }
      image.assetId = image.originalAssetId;
      delete image.originalAssetId;
    },
  };
}

/**
 * Aceita paredes detectadas numa imagem: todas num comando (um Ctrl+Z). Se `layer` for nova
 * (ainda não há paredes), ela é criada no topo no mesmo comando.
 */
export function detectedWallsAccepted(
  layer: Layer | Id,
  suggestions: readonly WallSuggestion[],
): Command {
  const n = suggestions.length;
  return {
    type: 'DetectedWallsAccepted',
    label: n === 1 ? 'Aceitar 1 parede detectada' : `Aceitar ${String(n)} paredes detectadas`,
    run: (draft) => {
      if (typeof layer !== 'string') addLayerOnTop(draft, layer);
      const layerId = typeof layer === 'string' ? layer : layer.id;
      if (createWallsFromSuggestions(draft, suggestions, layerId) === 0) {
        throw new WallError('As paredes sugeridas já existem no desenho');
      }
    },
  };
}

/**
 * Desenha uma parede. Se `layer` for uma camada nova (primeira parede), ela é criada no topo
 * no mesmo comando. Os ids (inclusive dos nós) são gerados aqui, para a ferramenta saber de
 * qual nó continuar a sequência.
 */
export function wallDrawn(input: {
  layer: Layer | Id;
  from: WallEndpoint;
  to: WallEndpoint;
  thicknessMm?: number;
  heightMm?: number;
}): { command: Command; startNodeId: Id; endNodeId: Id; wallId: Id } {
  const ids = {
    wall: createId(),
    fromNode: createId(),
    toNode: createId(),
    fromSplit: createId(),
    toSplit: createId(),
  };
  const newLayer = typeof input.layer === 'string' ? null : input.layer;
  const layerId = typeof input.layer === 'string' ? input.layer : input.layer.id;
  return {
    wallId: ids.wall,
    startNodeId: input.from.kind === 'node' ? input.from.nodeId : ids.fromNode,
    endNodeId: input.to.kind === 'node' ? input.to.nodeId : ids.toNode,
    command: {
      type: 'WallDrawn',
      label: 'Desenhar parede',
      run: (draft) => {
        if (newLayer) addLayerOnTop(draft, newLayer);
        drawWall(draft, {
          layerId,
          from: input.from,
          to: input.to,
          thicknessMm: input.thicknessMm,
          heightMm: input.heightMm,
          ids,
        });
      },
    },
  };
}

/** Coloca uma porta ou janela numa parede (a abertura chega pronta, com id). */
export function openingPlaced(opening: OpeningElement): Command {
  return {
    type: 'OpeningPlaced',
    label: opening.kind === 'door' ? 'Colocar porta' : 'Colocar janela',
    run: (draft) => {
      placeOpening(draft, opening);
    },
  };
}

/** Altera uma porta/janela (posição, medidas, lados); `label` vai para o histórico. */
export function openingChanged(id: Id, patch: OpeningPatch, label: string): Command {
  return {
    type: 'OpeningChanged',
    label,
    run: (draft) => {
      updateOpening(draft, id, patch);
    },
  };
}

/** Inverte o lado de abertura (`swing`) ou a dobradiça (`hinge`) das portas/janelas indicadas. */
export function openingsFlipped(
  ids: readonly Id[],
  which: 'swing' | 'hinge',
  label: string,
): Command {
  return {
    type: 'OpeningChanged',
    label,
    run: (draft) => {
      for (const id of ids) {
        const o = draft.elements[id];
        if (o?.type !== 'opening') continue;
        if (which === 'swing')
          updateOpening(draft, id, { swing: o.swing === 'left' ? 'right' : 'left' });
        else updateOpening(draft, id, { hinge: o.hinge === 'start' ? 'end' : 'start' });
      }
    },
  };
}

/** Cria um ambiente; `layer` novo (objeto Layer) entra abaixo da camada das paredes. */
export function roomCreated(layer: Layer | Id, room: RoomElement): Command {
  return {
    type: 'RoomCreated',
    label: 'Criar ambiente',
    run: (draft) => {
      addRoom(draft, layer, room);
    },
  };
}

export function roomChanged(id: Id, patch: RoomPatch, label: string): Command {
  return {
    type: 'RoomChanged',
    label,
    run: (draft) => {
      updateRoom(draft, id, patch);
    },
  };
}

/** Cria uma cota; `layer` novo (objeto Layer) entra no topo. */
export function dimensionCreated(layer: Layer | Id, dimension: DimensionElement): Command {
  return {
    type: 'DimensionCreated',
    label: 'Criar cota',
    run: (draft) => {
      addDimension(draft, layer, dimension);
    },
  };
}

export function dimensionOffsetChanged(id: Id, offsetMm: number): Command {
  return {
    type: 'DimensionChanged',
    label: 'Mover linha de cota',
    run: (draft) => {
      setDimensionOffset(draft, id, offsetMm);
    },
  };
}

/** Coloca um móvel; `layer` novo (objeto Layer) entra abaixo das paredes. */
export function furniturePlaced(
  layer: Layer | Id,
  element: FurnitureElement,
  name: string,
): Command {
  return {
    type: 'FurniturePlaced',
    label: `Colocar ${name.toLowerCase()}`,
    run: (draft) => {
      addFurniture(draft, layer, element);
    },
  };
}

/** Muda medidas ou espelhamento de um ou mais móveis (um passo no histórico). */
export function furnitureChanged(
  ids: readonly Id[],
  patch: FurniturePatch,
  label: string,
): Command {
  return {
    type: 'FurnitureChanged',
    label,
    run: (draft) => {
      updateFurniture(draft, ids, patch);
    },
  };
}

/** Espelha (alterna) cada móvel na largura. */
export function furnitureMirrored(ids: readonly Id[]): Command {
  return {
    type: 'FurnitureChanged',
    label: 'Espelhar móvel',
    run: (draft) => {
      for (const id of ids) {
        const el = draft.elements[id];
        if (el?.type === 'furniture') el.mirrored = !el.mirrored;
      }
    },
  };
}

/* ---------- Vistas 3D salvas (docs/3d.md) ---------- */

function viewIndex(draft: ProjectDocument, id: Id): number {
  const i = draft.views.findIndex((v) => v.id === id);
  if (i < 0) throw new WallError('Vista inexistente');
  return i;
}

/** Guarda uma vista no fim da lista. */
export function viewSaved(view: SavedView): Command {
  return {
    type: 'ViewSaved',
    label: `Salvar vista ${view.name}`,
    run: (draft) => {
      if (draft.views.length >= MAX_VIEWS)
        throw new WallError(`Limite de ${String(MAX_VIEWS)} vistas`);
      draft.views.push(view);
    },
  };
}

/** Renomeia a vista ou troca a câmera dela (atualizar com a câmera atual). */
export function viewChanged(
  id: Id,
  patch: Partial<Pick<SavedView, 'name' | 'mode' | 'position' | 'target'>>,
  label: string,
): Command {
  return {
    type: 'ViewChanged',
    label,
    run: (draft) => {
      const view = draft.views[viewIndex(draft, id)];
      if (!view) return;
      if (patch.name !== undefined) {
        const name = patch.name.trim();
        if (!name) throw new WallError('O nome não pode ficar vazio');
        view.name = name.slice(0, 100);
      }
      if (patch.mode) view.mode = patch.mode;
      if (patch.position) view.position = patch.position;
      if (patch.target) view.target = patch.target;
    },
  };
}

export function viewRemoved(id: Id, name: string): Command {
  return {
    type: 'ViewRemoved',
    label: `Apagar vista ${name}`,
    run: (draft) => {
      draft.views.splice(viewIndex(draft, id), 1);
    },
  };
}
