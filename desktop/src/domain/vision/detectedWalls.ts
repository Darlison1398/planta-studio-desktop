import { MIN_WALL_LENGTH_MM, type ProjectDocument } from '../model/document';
import type { ImageElement } from '../model/elements';
import { createId, type Id, type Point } from '../model/primitives';
import type { DetectedSegment } from '../ports/VisionService';
import { roundMm } from '../units/length';
import { distance, projectOnSegment, walls } from '../walls/geometry';
import { openingSpan, openingsOnWall } from '../walls/openings';
import { drawWall, type WallEndpoint } from '../walls/operations';

/*
 * Paredes detectadas numa imagem (docs/vision.md, tarefa 5.3): conversão de pixels para o
 * desenho e criação das paredes aceitas, conectadas entre si e às paredes que já existem.
 */

/** Parede sugerida, já em mm no desenho. */
export interface WallSuggestion {
  id: Id;
  a: Point;
  b: Point;
  thicknessMm: number;
}

/** Espessura das paredes criadas: múltiplo de 5 mm, entre 25 mm e 1 m. */
export const SUGGESTION_THICKNESS = { stepMm: 5, minMm: 25, maxMm: 1000 } as const;

export function roundThickness(mm: number): number {
  const { stepMm, minMm, maxMm } = SUGGESTION_THICKNESS;
  return Math.min(maxMm, Math.max(minMm, Math.round(mm / stepMm) * stepMm));
}

/** Ponto em pixels da imagem (origem no canto superior esquerdo) para o desenho. */
export function imagePixelToDocument(
  image: Pick<ImageElement, 'transform' | 'widthMm' | 'heightMm'>,
  sizePx: { width: number; height: number },
  p: Point,
): Point {
  const u = (p.x / sizePx.width - 0.5) * image.widthMm;
  const v = (p.y / sizePx.height - 0.5) * image.heightMm;
  const rad = (image.transform.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: roundMm(image.transform.x + u * cos - v * sin),
    y: roundMm(image.transform.y + u * sin + v * cos),
  };
}

/** Ponto do desenho para pixels da imagem (inverso de `imagePixelToDocument`). */
export function documentToImagePixel(
  image: Pick<ImageElement, 'transform' | 'widthMm' | 'heightMm'>,
  sizePx: { width: number; height: number },
  p: Point,
): Point {
  const rad = (image.transform.rotationDeg * Math.PI) / 180;
  const dx = p.x - image.transform.x;
  const dy = p.y - image.transform.y;
  const u = dx * Math.cos(rad) + dy * Math.sin(rad);
  const v = -dx * Math.sin(rad) + dy * Math.cos(rad);
  return {
    x: (u / image.widthMm + 0.5) * sizePx.width,
    y: (v / image.heightMm + 0.5) * sizePx.height,
  };
}

export interface PixelRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Retângulo do desenho (cantos `a` e `b`) para a região da imagem que ele cobre, em pixels
 * inteiros e recortada à imagem. null se não cobre nada.
 */
export function regionInImagePixels(
  image: Pick<ImageElement, 'transform' | 'widthMm' | 'heightMm'>,
  sizePx: { width: number; height: number },
  a: Point,
  b: Point,
): PixelRegion | null {
  const corners = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }].map((p) =>
    documentToImagePixel(image, sizePx, p),
  );
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))));
  const x1 = Math.min(sizePx.width, Math.ceil(Math.max(...corners.map((c) => c.x))));
  const y1 = Math.min(sizePx.height, Math.ceil(Math.max(...corners.map((c) => c.y))));
  if (x1 - x0 < 8 || y1 - y0 < 8) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Quantos mm do desenho vale 1 pixel da imagem (média dos dois eixos). */
export function mmPerPixel(
  image: Pick<ImageElement, 'widthMm' | 'heightMm'>,
  sizePx: { width: number; height: number },
): number {
  return (image.widthMm / sizePx.width + image.heightMm / sizePx.height) / 2;
}

/** Segmentos detectados (pixels) viram sugestões no desenho; descarta os curtos demais. */
export function suggestionsFromSegments(
  image: Pick<ImageElement, 'transform' | 'widthMm' | 'heightMm'>,
  sizePx: { width: number; height: number },
  segments: readonly DetectedSegment[],
): WallSuggestion[] {
  const mmPerPx = mmPerPixel(image, sizePx);
  return segments
    .map((s) => ({
      id: createId(),
      a: imagePixelToDocument(image, sizePx, { x: s.x1, y: s.y1 }),
      b: imagePixelToDocument(image, sizePx, { x: s.x2, y: s.y2 }),
      thicknessMm: roundThickness(s.thickness * mmPerPx),
    }))
    .filter((s) => distance(s.a, s.b) >= MIN_WALL_LENGTH_MM);
}

interface Piece {
  a: Point;
  b: Point;
  thicknessMm: number;
}

/** Divide sugestões onde a ponta de outra encosta no meio delas (junção em T). */
function splitAtJunctions(list: readonly WallSuggestion[]): Piece[] {
  const pieces: Piece[] = [];
  for (const s of list) {
    const cuts: number[] = [];
    const length = distance(s.a, s.b);
    for (const other of list) {
      if (other === s) continue;
      const tol = Math.max(s.thicknessMm, other.thicknessMm) / 2;
      for (const end of [other.a, other.b]) {
        const { point, t } = projectOnSegment(end, s.a, s.b);
        const along = t * length;
        if (
          distance(point, end) <= tol &&
          along > tol + MIN_WALL_LENGTH_MM &&
          along < length - tol - MIN_WALL_LENGTH_MM
        ) {
          cuts.push(t);
        }
      }
    }
    const ts = [0, ...cuts.sort((p, q) => p - q), 1];
    for (let i = 0; i + 1 < ts.length; i++) {
      const t0 = ts[i] ?? 0;
      const t1 = ts[i + 1] ?? 1;
      if ((t1 - t0) * length < MIN_WALL_LENGTH_MM) continue;
      const at = (t: number) => ({
        x: s.a.x + (s.b.x - s.a.x) * t,
        y: s.a.y + (s.b.y - s.a.y) * t,
      });
      pieces.push({ a: at(t0), b: at(t1), thicknessMm: s.thicknessMm });
    }
  }
  return pieces;
}

/** Agrupa pontas próximas (cantos) num ponto só: o centro do grupo. */
function clusterEnds(pieces: readonly Piece[]) {
  const ends = pieces.flatMap((p, i) => [
    { piece: i, point: p.a, tol: p.thicknessMm / 2 },
    { piece: i, point: p.b, tol: p.thicknessMm / 2 },
  ]);
  const parent = ends.map((_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] ?? r;
    return r;
  };
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      const p = ends[i];
      const q = ends[j];
      if (p && q && distance(p.point, q.point) <= Math.max(p.tol, q.tol)) {
        parent[find(i)] = find(j);
      }
    }
  }
  const groups = new Map<number, { sum: Point; n: number; tol: number }>();
  ends.forEach((e, i) => {
    const g = groups.get(find(i)) ?? { sum: { x: 0, y: 0 }, n: 0, tol: 0 };
    groups.set(find(i), {
      sum: { x: g.sum.x + e.point.x, y: g.sum.y + e.point.y },
      n: g.n + 1,
      tol: Math.max(g.tol, e.tol),
    });
  });
  const cluster = ends.map((_, i) => find(i));
  const center = (c: number) => {
    const g = groups.get(c);
    return g ? { point: { x: g.sum.x / g.n, y: g.sum.y / g.n }, tol: g.tol } : null;
  };
  return { cluster, center };
}

/** Onde um ponto novo se liga ao que já existe: nó próximo, eixo de parede próxima, ou solto. */
function endpointFor(doc: ProjectDocument, point: Point, tol: number): WallEndpoint {
  let best: { id: Id; d: number } | null = null;
  for (const node of Object.values(doc.wallNodes)) {
    const d = distance(node, point);
    if (d <= tol && (!best || d < best.d)) best = { id: node.id, d };
  }
  if (best) return { kind: 'node', nodeId: best.id };

  let onWall: { wallId: Id; point: Point; d: number } | null = null;
  for (const wall of walls(doc)) {
    const a = doc.wallNodes[wall.startNodeId];
    const b = doc.wallNodes[wall.endNodeId];
    if (!a || !b) continue;
    const { point: proj, t } = projectOnSegment(point, a, b);
    const d = distance(proj, point);
    const along = t * distance(a, b);
    const margin = Math.max(MIN_WALL_LENGTH_MM, wall.thicknessMm / 2);
    const inOpening = openingsOnWall(doc, wall.id).some((o) => {
      const [from, to] = openingSpan(o);
      return along > from && along < to;
    });
    if (
      d <= Math.max(tol, wall.thicknessMm / 2) &&
      along > margin &&
      along < distance(a, b) - margin &&
      !inOpening &&
      (!onWall || d < onWall.d)
    ) {
      onWall = { wallId: wall.id, point: proj, d };
    }
  }
  if (onWall) return { kind: 'wall', wallId: onWall.wallId, point: onWall.point };
  return { kind: 'point', point: { x: roundMm(point.x), y: roundMm(point.y) } };
}

/** O trecho p–q fica todo sobre paredes que já existem (seria repetido)? Amostra a cada 10 cm. */
function alongExistingWalls(doc: ProjectDocument, p: Point, q: Point, tol: number): boolean {
  const axes = walls(doc).flatMap((wall) => {
    const a = doc.wallNodes[wall.startNodeId];
    const b = doc.wallNodes[wall.endNodeId];
    return a && b ? [{ a, b, near: Math.max(tol, wall.thicknessMm / 2) }] : [];
  });
  if (axes.length === 0) return false;
  const steps = Math.max(1, Math.ceil(distance(p, q) / 100));
  for (let i = 0; i <= steps; i++) {
    const x = { x: p.x + ((q.x - p.x) * i) / steps, y: p.y + ((q.y - p.y) * i) / steps };
    if (!axes.some(({ a, b, near }) => distance(projectOnSegment(x, a, b).point, x) <= near)) {
      return false;
    }
  }
  return true;
}

/**
 * Cria as paredes das sugestões em `layerId` (rascunho de um comando). Cantos e junções em T
 * viram nós compartilhados; pontas perto de paredes existentes se ligam a elas. Pula trechos que
 * ficam sobre uma parede existente. Devolve quantas paredes foram criadas.
 */
export function createWallsFromSuggestions(
  doc: ProjectDocument,
  suggestions: readonly WallSuggestion[],
  layerId: Id,
): number {
  const pieces = splitAtJunctions(suggestions);
  const { cluster, center } = clusterEnds(pieces);
  const nodeOf = new Map<number, Id>();
  let created = 0;

  const endpoint = (c: number): WallEndpoint | null => {
    const known = nodeOf.get(c);
    if (known && known in doc.wallNodes) return { kind: 'node', nodeId: known };
    const at = center(c);
    return at ? endpointFor(doc, at.point, at.tol) : null;
  };

  pieces.forEach((piece, i) => {
    const ca = cluster[2 * i];
    const cb = cluster[2 * i + 1];
    if (ca === undefined || cb === undefined || ca === cb) return;
    const pa = center(ca)?.point;
    const pb = center(cb)?.point;
    if (!pa || !pb || distance(pa, pb) < MIN_WALL_LENGTH_MM) return;
    if (alongExistingWalls(doc, pa, pb, piece.thicknessMm / 2)) return;
    const from = endpoint(ca);
    const to = endpoint(cb);
    if (!from || !to) return;
    if (from.kind === 'node' && to.kind === 'node' && from.nodeId === to.nodeId) return;
    const ids = {
      wall: createId(),
      fromNode: createId(),
      toNode: createId(),
      fromSplit: createId(),
      toSplit: createId(),
    };
    const { startNodeId, endNodeId } = drawWall(doc, {
      layerId,
      from,
      to,
      thicknessMm: piece.thicknessMm,
      ids,
    });
    nodeOf.set(ca, startNodeId);
    nodeOf.set(cb, endNodeId);
    created++;
  });
  return created;
}

/** Distância entre dois segmentos (0 se se cruzam). */
function segmentDistance(p1: Point, p2: Point, q1: Point, q2: Point): number {
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const d1 = cross(q1, q2, p1);
  const d2 = cross(q1, q2, p2);
  const d3 = cross(p1, p2, q1);
  const d4 = cross(p1, p2, q2);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return 0;
  }
  const toSeg = (x: Point, a: Point, b: Point) => distance(projectOnSegment(x, a, b).point, x);
  return Math.min(toSeg(p1, q1, q2), toSeg(p2, q1, q2), toSeg(q1, p1, p2), toSeg(q2, p1, p2));
}

/**
 * Sugestões soltas: não encostam em nenhuma outra sugestão nem em parede existente (canto,
 * junção em T, cruzamento ou sobreposição, com folga de meia espessura). Costumam ser traços de
 * móveis, textos ou cotas lidos como parede.
 */
export function looseSuggestions(
  doc: ProjectDocument,
  suggestions: readonly WallSuggestion[],
): Id[] {
  const existing = walls(doc).flatMap((wall) => {
    const a = doc.wallNodes[wall.startNodeId];
    const b = doc.wallNodes[wall.endNodeId];
    return a && b ? [{ a, b, half: wall.thicknessMm / 2 }] : [];
  });
  // Caixa de cada sugestão: descarta logo os pares distantes (pode haver milhares).
  const boxes = suggestions.map((s) => ({
    minX: Math.min(s.a.x, s.b.x),
    maxX: Math.max(s.a.x, s.b.x),
    minY: Math.min(s.a.y, s.b.y),
    maxY: Math.max(s.a.y, s.b.y),
  }));
  const MAX_HALF = SUGGESTION_THICKNESS.maxMm / 2;
  return suggestions
    .filter((s, i) => {
      const half = s.thicknessMm / 2;
      const box = boxes[i];
      const touchesSuggestion = suggestions.some((o, j) => {
        const other = boxes[j];
        if (o.id === s.id || !box || !other) return false;
        const gap = Math.min(MAX_HALF, Math.max(half, o.thicknessMm / 2));
        if (
          other.minX > box.maxX + gap ||
          other.maxX < box.minX - gap ||
          other.minY > box.maxY + gap ||
          other.maxY < box.minY - gap
        ) {
          return false;
        }
        return segmentDistance(s.a, s.b, o.a, o.b) <= Math.max(half, o.thicknessMm / 2);
      });
      if (touchesSuggestion) return false;
      return !existing.some((w) => segmentDistance(s.a, s.b, w.a, w.b) <= Math.max(half, w.half));
    })
    .map((s) => s.id);
}
