import { Group, Layer } from 'react-konva';
import { useDocumentStore } from '@/stores/documentStore';
import { useViewportStore } from '@/stores/viewportStore';
import { canvasTheme } from '../../canvas/canvasTheme';
import { FurnitureShapes } from '../../canvas/elements/FurnitureSymbol';
import type { Viewport } from '../../viewport/viewport';
import { furniturePlacementAt, heldItem, useFurnitureToolStore } from './furnitureTool';

/** O móvel preso ao cursor, em tamanho real, onde vai ser colocado. */
export function FurniturePreview({ viewport }: { viewport: Viewport }) {
  const cursor = useViewportStore((s) => s.cursor);
  const { itemId, alt } = useFurnitureToolStore();
  useFurnitureToolStore((s) => s.rotationDeg);
  useDocumentStore((s) => s.document);
  const item = itemId ? heldItem() : null;
  if (!cursor || !item) return null;
  const { center, rotationDeg, onWall } = furniturePlacementAt(item, cursor, alt);
  return (
    <Layer
      listening={false}
      x={viewport.x}
      y={viewport.y}
      scaleX={viewport.scale}
      scaleY={viewport.scale}
    >
      <Group name="furniture-ghost" x={center.x} y={center.y} rotation={rotationDeg} opacity={0.75}>
        <FurnitureShapes
          shapes={item.shapes}
          widthMm={item.widthMm}
          depthMm={item.depthMm}
          mirrored={false}
          stroke={onWall ? canvasTheme.snapWall : canvasTheme.selection}
        />
      </Group>
    </Layer>
  );
}
