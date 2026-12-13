import type { KonvaEventObject } from 'konva/lib/Node';
import type { Vector2d } from 'konva/lib/types';
import type Konva from 'konva';
import { useRef } from 'react';
import { catalogItem } from '@/domain/furniture/catalog';
import { snapFurnitureToWall } from '@/domain/furniture/wallSnap';
import { normalizeDegrees, rotatedHalfExtents } from '@/domain/geometry/bounds';
import { snapCenterToGrid } from '@/domain/geometry/snap';
import { isTransformable, type TransformableElement } from '@/domain/model/elements';
import type { GeometryChange } from '@/domain/model/operations';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { documentToScreen, screenToDocument } from '../viewport/viewport';
import { commitGeometry } from './editSelection';
import { dragSession } from './dragSession';
import { getSelection } from './useSelection';
import { WALL_SNAP_PX } from '../tools/furniture/furnitureTool';
import { selectionHasWalls, startSelectionMove } from './wallEditing';

/** Elementos com posição/tamanho livres (hoje: imagens; depois móveis, textos…). */
type PositionedElement = TransformableElement;

/**
 * Props de interação para o nó Konva de um elemento:
 * clique seleciona (Shift alterna), arrastar move com encaixe na grade (Alt desliga o encaixe)
 * e, ao soltar, registra um único comando para todos os selecionados.
 */
export function useElementInteraction(element: PositionedElement) {
  const { id } = element;
  const dragged = useRef<Konva.Node | null>(null);

  /** Móvel com costas, arrastado sozinho: encosta na parede perto (girando); null se não. */
  const wallSnap = (pos: Vector2d, evt: MouseEvent | undefined): Vector2d | null => {
    const node = dragged.current;
    if (element.type !== 'furniture' || evt?.altKey || !node || getSelection().length !== 1) {
      return null;
    }
    if (!catalogItem(element.catalogId)?.againstWall) return null;
    const { document } = useDocumentStore.getState();
    const { viewport } = useViewportStore.getState();
    const snap = snapFurnitureToWall(
      document,
      { widthMm: element.widthMm, depthMm: element.heightMm },
      screenToDocument(pos, viewport),
      WALL_SNAP_PX / viewport.scale,
    );
    node.rotation(snap ? snap.rotationDeg : element.transform.rotationDeg);
    return snap ? documentToScreen(snap.center, viewport) : null;
  };

  const snap = (pos: Vector2d, evt: MouseEvent | undefined): Vector2d => {
    const onWall = wallSnap(pos, evt);
    if (onWall) return onWall;
    const { settings } = useDocumentStore.getState().document;
    if (!settings.snapToGrid || evt?.altKey) return pos;
    const { viewport } = useViewportStore.getState();
    const half = rotatedHalfExtents(
      element.widthMm,
      element.heightMm,
      element.transform.rotationDeg,
    );
    const center = snapCenterToGrid(screenToDocument(pos, viewport), half, settings.gridMm);
    return documentToScreen(center, viewport);
  };

  return {
    id,
    draggable: true,

    onPointerDown: (e: KonvaEventObject<PointerEvent>) => {
      if (e.evt.button !== 0) return;
      e.cancelBubble = true; // não inicia a seleção por retângulo
      dragSession.press(id);
      const selection = useSelectionStore.getState();
      if (e.evt.shiftKey) selection.toggle(id);
      else if (!getSelection().includes(id)) selection.setSelection([id]);
      // Seleção com paredes: o movimento é feito à mão (as paredes ligadas esticam).
      const node = e.target;
      const stage = node.getStage();
      const pos = stage?.getPointerPosition();
      if (stage && pos && getSelection().includes(id) && selectionHasWalls()) {
        node.draggable(false);
        startSelectionMove(stage, screenToDocument(pos, useViewportStore.getState().viewport), () =>
          node.draggable(true),
        );
      }
    },

    onDragStart: (e: KonvaEventObject<DragEvent>) => {
      const node = e.target;
      dragged.current = node;
      // Shift+clique pode ter acabado de remover este elemento da seleção.
      if (!getSelection().includes(id)) {
        node.stopDrag();
        return;
      }
      const layer = node.getLayer();
      const positions = new Map<string, Vector2d>();
      for (const selectedId of getSelection()) {
        const other = layer?.findOne((n: { id: () => string }) => n.id() === selectedId);
        if (other) positions.set(selectedId, other.getAbsolutePosition());
      }
      dragSession.begin(id, positions);
    },

    dragBoundFunc: (pos: Vector2d, evt: MouseEvent | undefined) =>
      dragSession.bound(id, pos, (p) => snap(p, evt)),

    onDragEnd: (e: KonvaEventObject<DragEvent>) => {
      dragged.current = null;
      if (!dragSession.end(id)) return;
      const layer = e.target.getLayer();
      const { elements } = useDocumentStore.getState().document;
      const changes: GeometryChange[] = [];
      for (const selectedId of getSelection()) {
        const node = layer?.findOne((n: { id: () => string }) => n.id() === selectedId);
        const el = elements[selectedId];
        if (!node || !el || !isTransformable(el)) continue;
        changes.push({
          id: selectedId,
          // A rotação pode ter mudado ao encostar um móvel na parede.
          transform: { x: node.x(), y: node.y(), rotationDeg: normalizeDegrees(node.rotation()) },
          widthMm: el.widthMm,
          heightMm: el.heightMm,
        });
      }
      commitGeometry('ElementMoved', changes);
    },
  };
}
