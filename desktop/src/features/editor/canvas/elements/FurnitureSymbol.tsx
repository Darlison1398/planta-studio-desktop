import { Ellipse, Line, Rect } from 'react-konva';
import type { SymbolShape } from '@/domain/furniture/catalog';
import { placeShape } from '@/domain/furniture/symbol';
import { useContentTheme } from '../contentTheme';

/** Formas Konva do móvel (traço fixo na tela; preenchimento opaco, para cobrir o piso). */
export function FurnitureShapes({
  shapes,
  widthMm,
  depthMm,
  mirrored,
  stroke,
  fill,
}: {
  shapes: SymbolShape[];
  widthMm: number;
  depthMm: number;
  mirrored: boolean;
  stroke?: string;
  fill?: string;
}) {
  const theme = useContentTheme();
  stroke ??= theme.furniture;
  fill ??= theme.furnitureFill;
  const p = { w: widthMm, h: depthMm, mirrored };
  const line = { stroke, strokeWidth: 1, strokeScaleEnabled: false, perfectDrawEnabled: false };
  return (
    <>
      {shapes.map((shape, i) => {
        const s = placeShape(shape, p);
        switch (s.kind) {
          case 'rect':
            return (
              <Rect
                key={i}
                x={s.x}
                y={s.y}
                width={s.width}
                height={s.height}
                cornerRadius={s.radius}
                fill={s.accent ? stroke : fill}
                {...line}
              />
            );
          case 'ellipse':
            return (
              <Ellipse
                key={i}
                x={s.cx}
                y={s.cy}
                radiusX={s.rx}
                radiusY={s.ry}
                fill={s.accent ? stroke : fill}
                {...line}
              />
            );
          case 'line':
            return <Line key={i} points={s.points} {...line} />;
        }
      })}
    </>
  );
}
