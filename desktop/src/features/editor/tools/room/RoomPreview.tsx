import { Circle, Layer, Line } from 'react-konva';
import { innerPolygon, faceAt } from '@/domain/rooms/rooms';
import { useDocumentStore } from '@/stores/documentStore';
import { useViewportStore } from '@/stores/viewportStore';
import { canvasTheme } from '../../canvas/canvasTheme';
import type { Viewport } from '../../viewport/viewport';
import { roomSnapAt, useRoomToolStore } from './roomTool';

const flat = (points: { x: number; y: number }[]) => points.flatMap((p) => [p.x, p.y]);

/**
 * Prévia da ferramenta Ambiente: sem desenho em andamento, destaca a região fechada sob o cursor
 * (onde o clique criaria o ambiente); durante um polígono livre, os lados e o lado até o cursor.
 */
export function RoomPreview({ viewport }: { viewport: Viewport }) {
  const cursor = useViewportStore((s) => s.cursor);
  const points = useRoomToolStore((s) => s.points);
  const alt = useRoomToolStore((s) => s.alt);
  const document = useDocumentStore((s) => s.document);
  if (!cursor) return null;
  const scale = viewport.scale;
  const common = { strokeScaleEnabled: false, listening: false };

  if (points.length === 0) {
    const cycle = faceAt(document, cursor);
    if (!cycle) return null;
    return (
      <Layer listening={false} x={viewport.x} y={viewport.y} scaleX={scale} scaleY={scale}>
        <Line
          name="room-hover"
          points={flat(innerPolygon(document, cycle))}
          closed
          fill={canvasTheme.selectionFill}
          stroke={canvasTheme.selection}
          strokeWidth={1}
          dash={[6 / scale, 4 / scale]}
          {...common}
        />
      </Layer>
    );
  }

  const snap = roomSnapAt(cursor, alt);
  const first = points[0];
  return (
    <Layer listening={false} x={viewport.x} y={viewport.y} scaleX={scale} scaleY={scale}>
      <Line
        points={flat([...points, snap.point])}
        closed={points.length >= 2}
        fill={canvasTheme.selectionFill}
        stroke={canvasTheme.selection}
        strokeWidth={1.5}
        {...common}
      />
      {first && points.length >= 3 && (
        <Circle
          x={first.x}
          y={first.y}
          radius={6 / scale}
          stroke={canvasTheme.snapNode}
          strokeWidth={2}
          {...common}
        />
      )}
    </Layer>
  );
}
