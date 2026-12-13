import type Konva from 'konva';
import { useMemo } from 'react';
import { create } from 'zustand';
import {
  dimensionOffsetChanged,
  openingChanged,
  selectionMoved,
  wallNodeMoved,
} from '@/domain/commands/commands';
import { dimensionEnds, offsetThrough } from '@/domain/dimensions/dimensions';
import type { ProjectDocument } from '@/domain/model/document';
import { isTransformable, type Element } from '@/domain/model/elements';
import type { GeometryChange } from '@/domain/model/operations';
import { createId, type Id, type Point } from '@/domain/model/primitives';
import { describeElements } from '@/domain/model/queries';
import { roundMm } from '@/domain/units/length';
import { nodesOfWalls, type NodeDropTarget } from '@/domain/walls/edit';
import { distance, wallsAtNode } from '@/domain/walls/geometry';
import { WallError } from '@/domain/walls/operations';
import { snapOffset } from '@/domain/walls/openingPlacement';
import { openingProblem, toFrame, wallFrame } from '@/domain/walls/openings';
import { snapWallPoint, type WallSnap } from '@/domain/walls/snap';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useViewportStore } from '@/stores/viewportStore';
import { SNAP_TOLERANCE_PX } from '../tools/wall/wallTool';
import { screenToDocument } from '../viewport/viewport';
import { getSelection } from './useSelection';

/*
 * Edição de paredes no canvas (tarefa 4.1b). Arrastes feitos à mão (não pelo drag do Konva):
 * durante o arraste só muda uma prévia, e o documento exibido é o documento com a prévia
 * aplicada — assim as paredes ligadas esticam ao vivo. Ao soltar, um único comando.
 */

export type EditPreview =
  /** Mover a seleção: imagens e nós das paredes deslocados por `delta`. */
  | { kind: 'move'; delta: Point; nodeIds: ReadonlySet<Id>; imageIds: ReadonlySet<Id> }
  /** Arrastar um canto. */
  | { kind: 'node'; nodeId: Id; snap: WallSnap }
  /** Deslizar uma porta/janela ao longo da parede; `problem` se não puder ficar ali. */
  | { kind: 'opening'; id: Id; offsetMm: number; problem: string | null }
  /** Arrastar a linha de uma cota (muda o afastamento). */
  | { kind: 'dimension'; id: Id; offsetMm: number };

export const useEditPreviewStore = create<{ preview: EditPreview | null }>()(() => ({
  preview: null,
}));

const setPreview = (preview: EditPreview | null) => {
  useEditPreviewStore.setState({ preview });
};

/** Documento com a prévia aplicada (cópia rasa; o original não muda). */
export function applyPreview(doc: ProjectDocument, preview: EditPreview | null): ProjectDocument {
  if (!preview) return doc;
  if (preview.kind === 'dimension') {
    const d = doc.elements[preview.id];
    if (d?.type !== 'dimension') return doc;
    return { ...doc, elements: { ...doc.elements, [d.id]: { ...d, offsetMm: preview.offsetMm } } };
  }
  if (preview.kind === 'opening') {
    const o = doc.elements[preview.id];
    if (o?.type !== 'opening') return doc;
    return { ...doc, elements: { ...doc.elements, [o.id]: { ...o, offsetMm: preview.offsetMm } } };
  }
  const wallNodes = { ...doc.wallNodes };
  if (preview.kind === 'node') {
    const node = wallNodes[preview.nodeId];
    if (node) wallNodes[preview.nodeId] = { ...node, ...preview.snap.point };
    return { ...doc, wallNodes };
  }
  const { delta } = preview;
  for (const id of preview.nodeIds) {
    const node = wallNodes[id];
    if (node) wallNodes[id] = { ...node, x: node.x + delta.x, y: node.y + delta.y };
  }
  const elements = { ...doc.elements };
  for (const id of preview.imageIds) {
    const el = elements[id];
    if (el && isTransformable(el)) {
      const { transform } = el;
      elements[id] = {
        ...el,
        transform: { ...transform, x: transform.x + delta.x, y: transform.y + delta.y },
      };
    }
  }
  return { ...doc, wallNodes, elements };
}

/** O documento como deve aparecer no canvas agora. */
export function useDisplayedDocument(): ProjectDocument {
  const document = useDocumentStore((s) => s.document);
  const preview = useEditPreviewStore((s) => s.preview);
  return useMemo(() => applyPreview(document, preview), [document, preview]);
}

function notifyError(title: string, error: unknown) {
  if (!(error instanceof WallError)) throw error;
  useNotificationStore.getState().notify({ kind: 'error', title, description: error.message });
}

/** Ponto do documento sob o ponteiro. */
function pointerInDocument(stage: Konva.Stage, evt: PointerEvent): Point | null {
  stage.setPointersPositions(evt);
  const pos = stage.getPointerPosition();
  return pos ? screenToDocument(pos, useViewportStore.getState().viewport) : null;
}

/** Arraste à mão a partir de um pointerdown: segue o ponteiro na janela até soltar. */
function pointerDrag(
  stage: Konva.Stage,
  onMove: (point: Point, evt: PointerEvent) => void,
  onEnd: (evt: PointerEvent | null) => void,
) {
  const move = (evt: PointerEvent) => {
    const point = pointerInDocument(stage, evt);
    if (point) onMove(point, evt);
  };
  const stop = (evt: PointerEvent | null) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('blur', cancel);
    onEnd(evt);
  };
  const up = (evt: PointerEvent) => {
    stop(evt);
  };
  const cancel = () => {
    stop(null);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('blur', cancel);
}

/** A seleção tem paredes? (então move à mão, esticando as paredes ligadas) */
export function selectionHasWalls(): boolean {
  const { elements } = useDocumentStore.getState().document;
  return getSelection().some((id) => elements[id]?.type === 'wall');
}

/** Monta o comando que desloca a seleção (imagens e paredes) por `delta`. */
export function moveSelectionCommand(delta: Point) {
  const { elements } = useDocumentStore.getState().document;
  const selected = getSelection()
    .map((id) => elements[id])
    .filter((e): e is Element => !!e);
  const images: GeometryChange[] = selected.filter(isTransformable).map((el) => ({
    id: el.id,
    transform: {
      ...el.transform,
      x: roundMm(el.transform.x + delta.x),
      y: roundMm(el.transform.y + delta.y),
    },
    widthMm: el.widthMm,
    heightMm: el.heightMm,
  }));
  const nodeIds = [
    ...nodesOfWalls(
      useDocumentStore.getState().document,
      selected.map((e) => e.id),
    ),
  ];
  return selectionMoved({ images, nodeIds, delta, subject: describeElements(selected) });
}

/** Executa o deslocamento; recusa (ex.: parede ligada curta demais) vira aviso. */
export function commitSelectionMove(delta: Point) {
  if (delta.x === 0 && delta.y === 0) return;
  try {
    useDocumentStore.getState().execute(moveSelectionCommand(delta));
  } catch (error) {
    notifyError('Não foi possível mover', error);
  }
}

/**
 * Começa a mover a seleção (com paredes) a partir do ponto pressionado. O deslocamento encaixa
 * em passos da grade (Alt solta). `onEnd` roda ao soltar ou cancelar.
 */
export function startSelectionMove(stage: Konva.Stage, start: Point, onEnd?: () => void) {
  const { document } = useDocumentStore.getState();
  const selected = getSelection();
  const nodeIds = nodesOfWalls(document, selected);
  const imageIds = new Set(
    selected.filter((id) => {
      const el = document.elements[id];
      return !!el && isTransformable(el);
    }),
  );
  let delta: Point = { x: 0, y: 0 };
  pointerDrag(
    stage,
    (point, evt) => {
      const { settings } = useDocumentStore.getState().document;
      const raw = { x: point.x - start.x, y: point.y - start.y };
      const g = settings.gridMm;
      delta =
        settings.snapToGrid && !evt.altKey
          ? { x: Math.round(raw.x / g) * g, y: Math.round(raw.y / g) * g }
          : { x: roundMm(raw.x), y: roundMm(raw.y) };
      setPreview({ kind: 'move', delta, nodeIds, imageIds });
    },
    (evt) => {
      setPreview(null);
      if (evt) commitSelectionMove(delta);
      onEnd?.();
    },
  );
}

/** Encaixe de um canto arrastado: nó → eixo → grade, ignorando o próprio canto e suas paredes. */
export function nodeSnapAt(nodeId: Id, raw: Point, altKey: boolean): WallSnap {
  const { document } = useDocumentStore.getState();
  const { settings } = document;
  const scale = useViewportStore.getState().viewport.scale;
  return snapWallPoint(document, raw, {
    toleranceMm: altKey ? 0 : SNAP_TOLERANCE_PX / scale,
    gridMm: settings.snapToGrid && !altKey ? settings.gridMm : null,
    exclude: {
      nodeIds: new Set([nodeId]),
      wallIds: new Set(wallsAtNode(document, nodeId).map((w) => w.id)),
    },
  });
}

function dropTarget(snap: WallSnap): NodeDropTarget {
  switch (snap.kind) {
    case 'node':
      return { kind: 'node', nodeId: snap.nodeId };
    case 'wall':
      return {
        kind: 'wall',
        wallId: snap.wallId,
        point: snap.point,
        ids: { node: createId(), wall: createId() },
      };
    default:
      return { kind: 'point', point: snap.point };
  }
}

/** Solta um canto: move, une a outro nó, ou cria um T sobre outra parede. */
export function commitNodeDrop(nodeId: Id, snap: WallSnap) {
  const node = useDocumentStore.getState().document.wallNodes[nodeId];
  if (!node || (snap.kind !== 'node' && snap.kind !== 'wall' && distance(node, snap.point) === 0)) {
    return;
  }
  try {
    useDocumentStore.getState().execute(wallNodeMoved(nodeId, dropTarget(snap)));
  } catch (error) {
    notifyError('Não foi possível mover o canto', error);
  }
}

/** Começa a arrastar um canto de parede. */
export function startNodeDrag(stage: Konva.Stage, nodeId: Id) {
  let snap: WallSnap | null = null;
  pointerDrag(
    stage,
    (point, evt) => {
      snap = nodeSnapAt(nodeId, point, evt.altKey);
      setPreview({ kind: 'node', nodeId, snap });
    },
    (evt) => {
      setPreview(null);
      if (evt && snap) commitNodeDrop(nodeId, snap);
    },
  );
}

/**
 * Começa a deslizar uma porta/janela ao longo da parede, a partir do ponto pressionado.
 * Encaixa no centro da parede e na grade (Alt solta); ao soltar, um comando — ou um aviso, se
 * sobrepuser outra abertura.
 */
export function startOpeningDrag(stage: Konva.Stage, id: Id, start: Point) {
  const { document } = useDocumentStore.getState();
  const opening = document.elements[id];
  const wall = opening?.type === 'opening' ? document.elements[opening.wallId] : undefined;
  const frame = wall?.type === 'wall' ? wallFrame(document, wall) : null;
  if (opening?.type !== 'opening' || wall?.type !== 'wall' || !frame) return;
  const grab = toFrame(frame, start).u - opening.offsetMm;
  const what = opening.kind === 'door' ? 'porta' : 'janela';
  let target: { offsetMm: number; problem: string | null } | null = null;
  pointerDrag(
    stage,
    (point, evt) => {
      const { settings } = useDocumentStore.getState().document;
      const scale = useViewportStore.getState().viewport.scale;
      const { offsetMm } = snapOffset(frame, toFrame(frame, point).u - grab, opening.widthMm, {
        toleranceMm: evt.altKey ? 0 : SNAP_TOLERANCE_PX / scale,
        gridMm: settings.snapToGrid && !evt.altKey ? settings.gridMm : null,
      });
      const problem = openingProblem(document, wall, offsetMm, opening.widthMm, id);
      target = { offsetMm, problem };
      setPreview({ kind: 'opening', id, offsetMm, problem });
    },
    (evt) => {
      setPreview(null);
      if (!evt || !target || Math.abs(target.offsetMm - opening.offsetMm) < 0.001) return;
      if (target.problem) {
        useNotificationStore.getState().notify({
          kind: 'error',
          title: `Não foi possível mover a ${what}`,
          description: target.problem,
        });
        return;
      }
      try {
        useDocumentStore
          .getState()
          .execute(openingChanged(id, { offsetMm: target.offsetMm }, `Mover ${what}`));
      } catch (error) {
        notifyError(`Não foi possível mover a ${what}`, error);
      }
    },
  );
}

/** Começa a arrastar a linha de uma cota: o afastamento segue o cursor (passos da grade; Alt solta). */
export function startDimensionDrag(stage: Konva.Stage, id: Id, start: Point) {
  const { document } = useDocumentStore.getState();
  const dim = document.elements[id];
  const ends = dim?.type === 'dimension' ? dimensionEnds(document, dim) : null;
  if (dim?.type !== 'dimension' || !ends) return;
  const [a, b] = ends;
  const grab = offsetThrough(a, b, start) - dim.offsetMm;
  let offset = dim.offsetMm;
  pointerDrag(
    stage,
    (point, evt) => {
      const { settings } = useDocumentStore.getState().document;
      const raw = offsetThrough(a, b, point) - grab;
      const g = settings.gridMm;
      offset = settings.snapToGrid && !evt.altKey ? Math.round(raw / g) * g : raw;
      setPreview({ kind: 'dimension', id, offsetMm: offset });
    },
    (evt) => {
      setPreview(null);
      if (!evt || Math.abs(offset - dim.offsetMm) < 0.001) return;
      useDocumentStore.getState().execute(dimensionOffsetChanged(id, offset));
    },
  );
}
