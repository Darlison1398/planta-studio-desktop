import { Circle, Layer, Line, Rect } from 'react-konva';
import {
  dimensionGeometry,
  offsetThrough,
  type DimensionSnap,
} from '@/domain/dimensions/dimensions';
import { formatLength } from '@/domain/units/length';
import { useDocumentStore } from '@/stores/documentStore';
import { useViewportStore } from '@/stores/viewportStore';
import { canvasTheme } from '../../canvas/canvasTheme';
import { DimensionShape } from '../../canvas/elements/DimensionShape';
import type { Viewport } from '../../viewport/viewport';
import { dimensionSnapAt, useDimensionToolStore } from './dimensionTool';

const MARKER_PX = 5;

/** Marcador do encaixe: círculo = canto, quadrado = borda de abertura, traço = face, cruz = grade. */
function Marker({ snap, scale }: { snap: DimensionSnap; scale: number }) {
  const r = MARKER_PX / scale;
  const { x, y } = snap.point;
  const common = { strokeWidth: 2, strokeScaleEnabled: false, listening: false };
  switch (snap.kind) {
    case 'node':
      return <Circle x={x} y={y} radius={r} stroke={canvasTheme.snapNode} {...common} />;
    case 'opening':
      return (
        <Rect
          x={x - r}
          y={y - r}
          width={2 * r}
          height={2 * r}
          stroke={canvasTheme.window}
          {...common}
        />
      );
    case 'face':
      return <Circle x={x} y={y} radius={r / 2} fill={canvasTheme.snapWall} {...common} />;
    case 'point':
      return (
        <Line
          points={[x - r, y, x + r, y, x, y, x, y - r, x, y + r]}
          stroke={canvasTheme.snapGrid}
          {...common}
        />
      );
  }
}

/** Prévia da ferramenta Cota: encaixe sob o cursor e a cota em construção, com a medida ao vivo. */
export function DimensionPreview({ viewport }: { viewport: Viewport }) {
  const cursor = useViewportStore((s) => s.cursor);
  const { start, end, shift, alt } = useDimensionToolStore();
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);
  useDocumentStore((s) => s.document);
  if (!cursor) return null;
  const scale = viewport.scale;
  const snap = end ? null : dimensionSnapAt(cursor, shift, alt);
  const a = start?.point;
  const b = end?.point ?? snap?.point;
  const geometry = a && b ? dimensionGeometry(a, b, end ? offsetThrough(a, b, cursor) : 0) : null;

  return (
    <Layer listening={false} x={viewport.x} y={viewport.y} scaleX={scale} scaleY={scale}>
      {geometry && (
        <DimensionShape
          geometry={geometry}
          text={formatLength(geometry.length, unit)}
          scale={scale}
          color={canvasTheme.selection}
          textName="dimension-preview"
        />
      )}
      {snap && <Marker snap={snap} scale={scale} />}
    </Layer>
  );
}
