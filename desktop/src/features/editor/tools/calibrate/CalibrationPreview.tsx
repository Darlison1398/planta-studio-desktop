import { Circle, Layer, Line } from 'react-konva';
import { useViewportStore } from '@/stores/viewportStore';
import { canvasTheme } from '../../canvas/canvasTheme';
import type { Viewport } from '../../viewport/viewport';
import { alignedPoint, useCalibrationStore } from './calibrateTool';

const MARKER_PX = 5;

/** Linha entre os dois pontos da calibração (o 2º segue o cursor até o clique). */
export function CalibrationPreview({ viewport }: { viewport: Viewport }) {
  const cursor = useViewportStore((s) => s.cursor);
  const { a, b, shift } = useCalibrationStore();
  const end = b ?? (a && cursor ? alignedPoint(a, cursor, shift) : null);
  const r = MARKER_PX / viewport.scale;
  const common = { strokeScaleEnabled: false, listening: false };
  return (
    <Layer
      listening={false}
      x={viewport.x}
      y={viewport.y}
      scaleX={viewport.scale}
      scaleY={viewport.scale}
    >
      {a && end && (
        <Line
          name="calibration-line"
          points={[a.x, a.y, end.x, end.y]}
          stroke={canvasTheme.snapNode}
          strokeWidth={2}
          dash={[8, 4]}
          {...common}
        />
      )}
      {[a, end].map((p, i) =>
        p ? (
          <Circle
            key={i}
            x={p.x}
            y={p.y}
            radius={r}
            stroke={canvasTheme.snapNode}
            strokeWidth={2}
            {...common}
          />
        ) : null,
      )}
    </Layer>
  );
}
