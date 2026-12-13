import { Circle, Group, Label, Layer, Line, Rect, Tag, Text } from 'react-konva';
import { DEFAULT_WALL_THICKNESS_MM } from '@/domain/model/elements';
import type { Point } from '@/domain/model/primitives';
import { formatLength } from '@/domain/units/length';
import { distance } from '@/domain/walls/geometry';
import type { WallSnap } from '@/domain/walls/snap';
import { useDocumentStore } from '@/stores/documentStore';
import { useViewportStore } from '@/stores/viewportStore';
import { canvasTheme } from '../../canvas/canvasTheme';
import type { Viewport } from '../../viewport/viewport';
import { useWallToolStore, wallSnapAt } from './wallTool';

const MARKER_PX = 6;
const LABEL_FONT_PX = 12;

/** Retângulo do eixo a→b com a espessura (prévia sem junções). */
function previewRect(a: Point, b: Point, thickness: number): number[] {
  const d = distance(a, b);
  if (d === 0) return [];
  const nx = (-(b.y - a.y) / d) * (thickness / 2);
  const ny = ((b.x - a.x) / d) * (thickness / 2);
  return [a.x + nx, a.y + ny, b.x + nx, b.y + ny, b.x - nx, b.y - ny, a.x - nx, a.y - ny];
}

function SnapMarker({ snap, scale }: { snap: WallSnap; scale: number }) {
  const r = MARKER_PX / scale;
  const { x, y } = snap.point;
  const common = { strokeWidth: 2, strokeScaleEnabled: false, listening: false };
  switch (snap.kind) {
    case 'node':
      return <Circle x={x} y={y} radius={r} stroke={canvasTheme.snapNode} {...common} />;
    case 'wall':
      return (
        <Rect
          x={x - r}
          y={y - r}
          width={r * 2}
          height={r * 2}
          rotation={0}
          stroke={canvasTheme.snapWall}
          {...common}
        />
      );
    default:
      return (
        <Group listening={false}>
          <Line points={[x - r, y, x + r, y]} stroke={canvasTheme.snapGrid} {...common} />
          <Line points={[x, y - r, x, y + r]} stroke={canvasTheme.snapGrid} {...common} />
        </Group>
      );
  }
}

/**
 * Prévia da ferramenta Parede, no espaço do documento: marcador de encaixe sob o cursor e,
 * durante uma sequência, a parede em construção com o comprimento ao vivo (ou o digitado).
 */
export function WallPreview({ viewport }: { viewport: Viewport }) {
  const cursor = useViewportStore((s) => s.cursor);
  const anchor = useWallToolStore((s) => s.anchor);
  const modifiers = useWallToolStore((s) => s.modifiers);
  const lengthText = useWallToolStore((s) => s.lengthText);
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);
  // O documento entra na dependência do encaixe (nós e paredes existentes).
  useDocumentStore((s) => s.document);

  if (!cursor) return null;
  const snap = wallSnapAt(cursor, modifiers);
  const scale = viewport.scale;
  const length = anchor ? distance(anchor.point, snap.point) : 0;
  const mid = anchor
    ? { x: (anchor.point.x + snap.point.x) / 2, y: (anchor.point.y + snap.point.y) / 2 }
    : snap.point;
  const labelText =
    lengthText !== null ? `${lengthText}▌ (Enter)` : anchor ? formatLength(length, unit) : null;

  return (
    <Layer listening={false} x={viewport.x} y={viewport.y} scaleX={scale} scaleY={scale}>
      {anchor && length > 0 && (
        <>
          <Line
            points={previewRect(anchor.point, snap.point, DEFAULT_WALL_THICKNESS_MM)}
            closed
            fill={canvasTheme.wallPreviewFill}
            stroke={canvasTheme.selection}
            strokeWidth={1}
            strokeScaleEnabled={false}
          />
          <Line
            points={[anchor.point.x, anchor.point.y, snap.point.x, snap.point.y]}
            stroke={canvasTheme.selection}
            strokeWidth={1}
            dash={[4 / scale, 4 / scale]}
            strokeScaleEnabled={false}
          />
        </>
      )}
      <SnapMarker snap={snap} scale={scale} />
      {labelText && (
        <Label x={mid.x} y={mid.y} offsetY={-14 / scale}>
          <Tag fill={canvasTheme.labelBackground} cornerRadius={3 / scale} />
          <Text
            name="wall-length"
            text={labelText}
            fontSize={LABEL_FONT_PX / scale}
            padding={4 / scale}
            fill={canvasTheme.label}
          />
        </Label>
      )}
    </Layer>
  );
}
