import type { SymbolShape } from './catalog';

/*
 * Desenho de um móvel a partir das formas normalizadas do catálogo (x na largura, y na
 * profundidade, costas em y = 0), em mm, centrado na origem. `mirrored` espelha na largura.
 */

interface Placed {
  w: number;
  h: number;
  mirrored: boolean;
}

/** x normalizado → mm a partir do centro (espelhado se for o caso). */
const px = (x: number, { w, mirrored }: Placed) => (mirrored ? 0.5 - x : x - 0.5) * w;
const py = (y: number, { h }: Placed) => (y - 0.5) * h;

/** Forma em mm, centrada na origem (usada no canvas e nas miniaturas SVG). */
export function placeShape(shape: SymbolShape, p: Placed) {
  switch (shape.t) {
    case 'rect': {
      const width = shape.w * p.w;
      const height = shape.h * p.h;
      const x = p.mirrored ? px(shape.x + shape.w, p) : px(shape.x, p);
      return {
        kind: 'rect' as const,
        x,
        y: py(shape.y, p),
        width,
        height,
        radius: (shape.r ?? 0) * Math.min(width, height),
        accent: !!shape.accent,
      };
    }
    case 'ellipse':
      return {
        kind: 'ellipse' as const,
        cx: px(shape.cx, p),
        cy: py(shape.cy, p),
        rx: shape.rx * p.w,
        ry: shape.ry * p.h,
        accent: !!shape.accent,
      };
    case 'line': {
      const points: number[] = [];
      for (let i = 0; i + 1 < shape.pts.length; i += 2) {
        points.push(px(shape.pts[i] ?? 0, p), py(shape.pts[i + 1] ?? 0, p));
      }
      return { kind: 'line' as const, points };
    }
  }
}
