import type { KonvaEventObject } from 'konva/lib/Node';
import { useMemo } from 'react';
import { Circle, Group, Line } from 'react-konva';
import type { Id } from '@/domain/model/primitives';
import { nodesOfWalls } from '@/domain/walls/edit';
import { wallDisplay } from '@/domain/walls/display';
import { wallOutlines } from '@/domain/walls/outline';
import { useUiStore } from '@/stores/uiStore';
import { startNodeDrag, useDisplayedDocument, useEditPreviewStore } from '../selection/wallEditing';
import { documentToScreen, type Viewport } from '../viewport/viewport';
import { canvasTheme } from './canvasTheme';

const HANDLE_PX = 5;

/**
 * Portas e janelas selecionadas: contorno do vão (vermelho ao arrastar para onde não cabe).
 * Paredes selecionadas, em coordenadas de tela: contorno de destaque e uma alça em cada canto.
 * Arrastar uma alça move o canto (as paredes dele esticam); soltar sobre outro canto une os
 * dois, sobre outra parede cria um T.
 */
export function WallSelection({ selection, viewport }: { selection: Id[]; viewport: Viewport }) {
  const document = useDisplayedDocument();
  const preview = useEditPreviewStore((s) => s.preview);
  const isSelecting = useUiStore((s) => s.tool === 'select');
  const wallIds = useMemo(
    () => selection.filter((id) => document.elements[id]?.type === 'wall'),
    [selection, document],
  );
  const openingIds = useMemo(
    () => selection.filter((id) => document.elements[id]?.type === 'opening'),
    [selection, document],
  );
  const outlines = useMemo(() => wallOutlines(document), [document]);
  const roomIds = useMemo(
    () => selection.filter((id) => document.elements[id]?.type === 'room'),
    [selection, document],
  );
  const display = useMemo(() => wallDisplay(document), [document]);
  const gaps = display.gaps;
  const dimensionIds = selection.filter((id) => document.elements[id]?.type === 'dimension');
  if (
    wallIds.length === 0 &&
    openingIds.length === 0 &&
    roomIds.length === 0 &&
    dimensionIds.length === 0
  ) {
    return null;
  }

  const toScreen = (points: { x: number; y: number }[]) =>
    points.flatMap((p) => {
      const s = documentToScreen(p, viewport);
      return [s.x, s.y];
    });

  const draggedNode = preview?.kind === 'node' ? preview : null;
  const handleColor = (id: Id) => {
    if (draggedNode?.nodeId !== id) return canvasTheme.anchorFill;
    if (draggedNode.snap.kind === 'node') return canvasTheme.snapNode;
    if (draggedNode.snap.kind === 'wall') return canvasTheme.snapWall;
    return canvasTheme.anchorFill;
  };

  return (
    <Group>
      {dimensionIds.map((id) => {
        const g = display.dimensions.get(id);
        return g ? (
          <Line
            key={id}
            name="dimension-selection"
            points={toScreen([g.lineA, g.lineB])}
            stroke={canvasTheme.selection}
            strokeWidth={3}
            listening={false}
          />
        ) : null;
      })}
      {roomIds.map((id) => {
        const polygon = display.rooms.get(id);
        return polygon ? (
          <Line
            key={id}
            name="room-selection"
            points={toScreen(polygon)}
            closed
            stroke={canvasTheme.selection}
            strokeWidth={2}
            dash={[6, 4]}
            listening={false}
          />
        ) : null;
      })}
      {openingIds.map((id) => {
        const gap = gaps.get(id);
        const invalid = preview?.kind === 'opening' && preview.id === id && preview.problem;
        return gap ? (
          <Line
            key={id}
            name="opening-selection"
            points={toScreen(gap)}
            closed
            stroke={invalid ? canvasTheme.openingPreviewInvalid : canvasTheme.selection}
            strokeWidth={2}
            listening={false}
          />
        ) : null;
      })}
      {wallIds.map((id) => {
        const outline = outlines.get(id);
        return outline ? (
          <Line
            key={id}
            name="wall-selection"
            points={toScreen(outline)}
            closed
            stroke={canvasTheme.selection}
            strokeWidth={2}
            listening={false}
          />
        ) : null;
      })}
      {isSelecting &&
        [...nodesOfWalls(document, wallIds)].map((nodeId) => {
          const node = document.wallNodes[nodeId];
          if (!node) return null;
          const { x, y } = documentToScreen(node, viewport);
          return (
            <Circle
              key={nodeId}
              name="wall-handle"
              id={`handle-${nodeId}`}
              x={x}
              y={y}
              radius={HANDLE_PX}
              hitStrokeWidth={8}
              fill={handleColor(nodeId)}
              stroke={canvasTheme.selection}
              strokeWidth={1.5}
              onPointerDown={(e: KonvaEventObject<PointerEvent>) => {
                if (e.evt.button !== 0) return;
                e.cancelBubble = true;
                const stage = e.target.getStage();
                if (stage) startNodeDrag(stage, nodeId);
              }}
              onPointerEnter={(e: KonvaEventObject<PointerEvent>) => {
                const container = e.target.getStage()?.container();
                if (container) container.style.cursor = 'move';
              }}
              onPointerLeave={(e: KonvaEventObject<PointerEvent>) => {
                const container = e.target.getStage()?.container();
                if (container) container.style.cursor = '';
              }}
            />
          );
        })}
    </Group>
  );
}
