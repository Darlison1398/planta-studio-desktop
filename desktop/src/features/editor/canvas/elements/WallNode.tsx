import type { KonvaEventObject } from 'konva/lib/Node';
import { Line } from 'react-konva';
import type { WallElement } from '@/domain/model/elements';
import type { Point } from '@/domain/model/primitives';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { startSelectionMove } from '../../selection/wallEditing';
import { getSelection } from '../../selection/useSelection';
import { screenToDocument } from '../../viewport/viewport';
import { canvasTheme } from '../canvasTheme';

/*
 * Paredes em duas passadas (por camada): primeiro o traço de todas, depois o preenchimento de
 * todas por cima. O preenchimento cobre a metade interna do traço e as costuras entre paredes
 * vizinhas; sobra só a borda externa do conjunto, como numa planta. O preenchimento leva um traço
 * fino da própria cor para esconder o antisserrilhado entre paredes vizinhas.
 */

/** Traço da 1ª passada (px de tela): o da 2ª cobre 1 px, sobra 1 px de borda visível. */
const OUTLINE_PX = 3;
const SEAM_PX = 1;

const flat = (outline: Point[]) => outline.flatMap((p) => [p.x, p.y]);

/** 1ª passada: contorno (só a metade externa fica visível). */
export function WallStroke({ element, outline }: { element: WallElement; outline: Point[] }) {
  return (
    <Line
      points={flat(outline)}
      closed
      visible={element.visible}
      stroke={canvasTheme.wallStroke}
      strokeWidth={OUTLINE_PX}
      strokeScaleEnabled={false}
      // Arredondado: a esquadria do traço passaria da ponta nos cantos externos.
      lineJoin="round"
      perfectDrawEnabled={false}
      listening={false}
    />
  );
}

/** Clique seleciona (Shift alterna); arrastar move a seleção, esticando as paredes ligadas. */
function onWallPointerDown(id: string, e: KonvaEventObject<PointerEvent>) {
  if (e.evt.button !== 0) return;
  e.cancelBubble = true; // não inicia a seleção por retângulo
  const selection = useSelectionStore.getState();
  if (e.evt.shiftKey) selection.toggle(id);
  else if (!getSelection().includes(id)) selection.setSelection([id]);
  const stage = e.target.getStage();
  const pos = stage?.getPointerPosition();
  if (!stage || !pos || !getSelection().includes(id)) return;
  startSelectionMove(stage, screenToDocument(pos, useViewportStore.getState().viewport));
}

/** 2ª passada: preenchimento; é a parte que recebe o clique. */
export function WallNode({ element, outline }: { element: WallElement; outline: Point[] }) {
  return (
    <Line
      id={element.id}
      name="wall"
      points={flat(outline)}
      closed
      visible={element.visible}
      fill={canvasTheme.wallFill}
      stroke={canvasTheme.wallFill}
      strokeWidth={SEAM_PX}
      strokeScaleEnabled={false}
      lineJoin="miter"
      perfectDrawEnabled={false}
      listening={!element.locked}
      onPointerDown={(e) => {
        onWallPointerDown(element.id, e);
      }}
    />
  );
}
