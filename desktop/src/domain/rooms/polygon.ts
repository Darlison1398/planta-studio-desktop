import type { Point } from '../model/primitives';

/*
 * Polígonos simples em mm (Y para baixo). Funções puras usadas por ambientes.
 */

/** Área com sinal (fórmula do laço). Positiva no sentido horário da tela (Y para baixo). */
export function signedArea(poly: readonly Point[]): number {
  let sum = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (q) sum += p.x * q.y - q.x * p.y;
  });
  return sum / 2;
}

export function polygonArea(poly: readonly Point[]): number {
  return Math.abs(signedArea(poly));
}

export function perimeter(poly: readonly Point[]): number {
  let sum = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (q) sum += Math.hypot(q.x - p.x, q.y - p.y);
  });
  return sum;
}

/** Ponto dentro do polígono (raio horizontal; borda conta como incerta). */
export function pointInPolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

const cross = (o: Point, a: Point, b: Point) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Algum par de lados não vizinhos se cruza? */
export function selfIntersects(poly: readonly Point[]): boolean {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // vizinhos pelo fechamento
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const c = poly[j];
      const d = poly[(j + 1) % n];
      if (a && b && c && d && segmentsCross(a, b, c, d)) return true;
    }
  }
  return false;
}

/**
 * Onde pôr o rótulo: o centroide, se cair dentro; senão o meio do trecho mais largo da linha
 * horizontal que passa por ele (polígonos em L, em U…).
 */
export function labelPoint(poly: readonly Point[]): Point {
  const a = signedArea(poly);
  let cx = 0;
  let cy = 0;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (!q) return;
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  });
  const centroid = a === 0 ? (poly[0] ?? { x: 0, y: 0 }) : { x: cx / (6 * a), y: cy / (6 * a) };
  if (pointInPolygon(centroid, poly)) return centroid;
  const xs: number[] = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const p = poly[i];
    const q = poly[j];
    if (!p || !q || p.y > centroid.y === q.y > centroid.y) continue;
    xs.push(p.x + ((centroid.y - p.y) * (q.x - p.x)) / (q.y - p.y));
  }
  xs.sort((m, n) => m - n);
  let best: Point = centroid;
  let width = -1;
  for (let i = 0; i + 1 < xs.length; i += 2) {
    const from = xs[i] ?? 0;
    const to = xs[i + 1] ?? 0;
    if (to - from > width) {
      width = to - from;
      best = { x: (from + to) / 2, y: centroid.y };
    }
  }
  return best;
}
