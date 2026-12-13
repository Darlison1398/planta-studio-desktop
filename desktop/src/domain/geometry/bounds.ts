import { dimensionEnds, dimensionGeometry } from '../dimensions/dimensions';
import { roomPolygon } from '../rooms/rooms';
import type { ProjectDocument } from '../model/document';
import type { Element } from '../model/elements';
import type { Point, Transform } from '../model/primitives';
import type { Mm } from '../units/length';

/** Retângulo alinhado aos eixos, em mm. */
export interface Rect {
  x: Mm;
  y: Mm;
  width: Mm;
  height: Mm;
}

/** Meia largura/altura do retângulo envolvente de um retângulo w×h girado. */
export function rotatedHalfExtents(widthMm: Mm, heightMm: Mm, rotationDeg: number) {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    x: (widthMm * cos + heightMm * sin) / 2,
    y: (widthMm * sin + heightMm * cos) / 2,
  };
}

/** Retângulo envolvente de um elemento centrado em `transform`, já considerando a rotação. */
export function transformedBounds(transform: Transform, widthMm: Mm, heightMm: Mm): Rect {
  const half = rotatedHalfExtents(widthMm, heightMm, transform.rotationDeg);
  return {
    x: transform.x - half.x,
    y: transform.y - half.y,
    width: half.x * 2,
    height: half.y * 2,
  };
}

/** Retângulo envolvente. Paredes: os dois nós com folga de meia espessura (cobre as junções). */
export function elementBounds(element: Element, doc: ProjectDocument): Rect {
  switch (element.type) {
    case 'image':
    case 'furniture':
      return transformedBounds(element.transform, element.widthMm, element.heightMm);
    case 'wall': {
      const a = doc.wallNodes[element.startNodeId];
      const b = doc.wallNodes[element.endNodeId];
      if (!a || !b) return { x: 0, y: 0, width: 0, height: 0 };
      const pad = element.thicknessMm / 2;
      return rectFromCorners(
        { x: Math.min(a.x, b.x) - pad, y: Math.min(a.y, b.y) - pad },
        { x: Math.max(a.x, b.x) + pad, y: Math.max(a.y, b.y) + pad },
      );
    }
    case 'dimension': {
      const ends = dimensionEnds(doc, element);
      const g = ends ? dimensionGeometry(ends[0], ends[1], element.offsetMm) : null;
      if (!g) return { x: 0, y: 0, width: 0, height: 0 };
      const pts = [g.a, g.b, g.lineA, g.lineB];
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      return rectFromCorners(
        { x: Math.min(...xs), y: Math.min(...ys) },
        { x: Math.max(...xs), y: Math.max(...ys) },
      );
    }
    case 'room': {
      const poly = roomPolygon(doc, element);
      if (poly.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
      const xs = poly.map((p) => p.x);
      const ys = poly.map((p) => p.y);
      return rectFromCorners(
        { x: Math.min(...xs), y: Math.min(...ys) },
        { x: Math.max(...xs), y: Math.max(...ys) },
      );
    }
    case 'opening': {
      // O trecho da parede ocupado, com a espessura (o arco da porta não entra).
      const wall = doc.elements[element.wallId];
      const a = wall?.type === 'wall' ? doc.wallNodes[wall.startNodeId] : undefined;
      const b = wall?.type === 'wall' ? doc.wallNodes[wall.endNodeId] : undefined;
      if (wall?.type !== 'wall' || !a || !b) return { x: 0, y: 0, width: 0, height: 0 };
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const dir = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
      const half = wall.thicknessMm / 2;
      const corners = [-1, 1].flatMap((su) =>
        [-1, 1].map((sv) => {
          const u = element.offsetMm + (su * element.widthMm) / 2;
          return { x: a.x + dir.x * u - dir.y * sv * half, y: a.y + dir.y * u + dir.x * sv * half };
        }),
      );
      const xs = corners.map((p) => p.x);
      const ys = corners.map((p) => p.y);
      return rectFromCorners(
        { x: Math.min(...xs), y: Math.min(...ys) },
        { x: Math.max(...xs), y: Math.max(...ys) },
      );
    }
  }
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
  );
}

/** Retângulo entre dois cantos quaisquer (ex.: início e fim de um arraste). */
export function rectFromCorners(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

const DEGREE_PRECISION = 1e6;

/**
 * Ângulo em graus no intervalo [0, 360), arredondado a 0,000001°.
 * O arredondamento remove ruído de ponto flutuante (o Konva entrega 89,99999999999989° ao encaixar em 90°).
 */
export function normalizeDegrees(deg: number): number {
  const rounded = Math.round(deg * DEGREE_PRECISION) / DEGREE_PRECISION;
  const normalized = ((rounded % 360) + 360) % 360;
  return normalized === 360 ? 0 : normalized;
}
