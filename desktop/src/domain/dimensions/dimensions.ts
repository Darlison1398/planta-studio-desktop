import type { Layer, ProjectDocument } from '../model/document';
import type { DimensionAnchor, DimensionElement } from '../model/elements';
import type { Id, Point } from '../model/primitives';
import { roundMm } from '../units/length';
import { WallError } from '../walls/errors';
import { distance, walls } from '../walls/geometry';
import {
  framePoint,
  openings,
  openingSpan,
  toFrame,
  wallFrame,
  type WallFrame,
} from '../walls/openings';

/*
 * Cotas (docs/dimensions.md): pontas ligadas a cantos, faces de parede e bordas de aberturas
 * (acompanham as paredes) ou pontos fixos.
 */

/** Menor distância medida aceita (mm). */
export const MIN_DIMENSION_MM = 1;
/** Folga para reconhecer que uma ponta continua no mesmo lugar depois de mudar o grafo. */
const SAME_POINT_MM = 0.5;

export function dimensions(doc: ProjectDocument): DimensionElement[] {
  return Object.values(doc.elements).filter((e): e is DimensionElement => e.type === 'dimension');
}

function frameOf(doc: ProjectDocument, wallId: Id): WallFrame | null {
  const wall = doc.elements[wallId];
  return wall?.type === 'wall' ? wallFrame(doc, wall) : null;
}

const sideSign = (side: 'left' | 'right') => (side === 'left' ? 1 : -1);

/** Posição da ponta em mm, ou null se o que ela referencia não existe (ou saiu da parede). */
export function resolveAnchor(doc: ProjectDocument, anchor: DimensionAnchor): Point | null {
  switch (anchor.kind) {
    case 'point':
      return anchor.point;
    case 'node': {
      const node = doc.wallNodes[anchor.nodeId];
      return node ? { x: node.x, y: node.y } : null;
    }
    case 'face': {
      const frame = frameOf(doc, anchor.wallId);
      if (!frame || anchor.u < -SAME_POINT_MM || anchor.u > frame.length + SAME_POINT_MM)
        return null;
      return framePoint(frame, anchor.u, sideSign(anchor.side) * frame.half);
    }
    case 'opening': {
      const opening = doc.elements[anchor.openingId];
      if (opening?.type !== 'opening') return null;
      const frame = frameOf(doc, opening.wallId);
      if (!frame) return null;
      const [from, to] = openingSpan(opening);
      return framePoint(
        frame,
        anchor.edge === 'from' ? from : to,
        sideSign(anchor.side) * frame.half,
      );
    }
  }
}

/** Pontas medidas (null se alguma não resolve). */
export function dimensionEnds(
  doc: ProjectDocument,
  dim: Pick<DimensionElement, 'start' | 'end'>,
): [Point, Point] | null {
  const a = resolveAnchor(doc, dim.start);
  const b = resolveAnchor(doc, dim.end);
  return a && b ? [a, b] : null;
}

/** Desenho da cota em mm. Linha de cota, chamadas e onde vai o texto. */
export interface DimensionGeometry {
  a: Point;
  b: Point;
  length: number;
  /** Linha de cota (afastada). */
  lineA: Point;
  lineB: Point;
  /** Direção unitária a→b e perpendicular à esquerda. */
  dir: Point;
  perp: Point;
  /** Lado para onde a linha foi afastada (+1/−1): o texto vai desse lado. */
  side: 1 | -1;
}

export function dimensionGeometry(a: Point, b: Point, offsetMm: number): DimensionGeometry | null {
  const length = distance(a, b);
  if (length < MIN_DIMENSION_MM) return null;
  const dir = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const perp = { x: -dir.y, y: dir.x };
  const shift = (p: Point) => ({ x: p.x + perp.x * offsetMm, y: p.y + perp.y * offsetMm });
  return { a, b, length, lineA: shift(a), lineB: shift(b), dir, perp, side: offsetMm < 0 ? -1 : 1 };
}

/** Afastamento (mm, com sinal) que põe a linha de cota passando pelo ponto `p`. */
export function offsetThrough(a: Point, b: Point, p: Point): number {
  const length = distance(a, b) || 1;
  const perp = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  return roundMm((p.x - a.x) * perp.x + (p.y - a.y) * perp.y);
}

/* ---------- Encaixe ---------- */

export type DimensionSnap = {
  anchor: DimensionAnchor;
  point: Point;
  kind: DimensionAnchor['kind'];
};

export interface DimensionSnapOptions {
  toleranceMm: number;
  gridMm: number | null;
}

/** Paredes visíveis em camadas visíveis (atraem o cursor). */
function visibleWallIds(doc: ProjectDocument): Set<Id> {
  const ids = new Set<Id>();
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const id of layer.elementIds) {
      const el = doc.elements[id];
      if (el?.type === 'wall' && el.visible) ids.add(id);
    }
  }
  return ids;
}

function nearest(candidates: DimensionSnap[], raw: Point, tol: number): DimensionSnap | null {
  let best: DimensionSnap | null = null;
  let bestD = tol;
  for (const c of candidates) {
    const d = distance(c.point, raw);
    if (d <= bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/**
 * Encaixe das pontas, por prioridade: canto (nó) → borda de porta/janela (numa face) → face de
 * parede → grade. Sem nada perto e sem grade: ponto livre.
 */
export function snapDimensionPoint(
  doc: ProjectDocument,
  raw: Point,
  options: DimensionSnapOptions,
): DimensionSnap {
  const tol = options.toleranceMm;
  const visible = visibleWallIds(doc);
  const shown = walls(doc).filter((w) => visible.has(w.id));

  const nodes: DimensionSnap[] = [];
  for (const wall of shown) {
    for (const nodeId of [wall.startNodeId, wall.endNodeId]) {
      const node = doc.wallNodes[nodeId];
      if (node)
        nodes.push({
          anchor: { kind: 'node', nodeId },
          point: { x: node.x, y: node.y },
          kind: 'node',
        });
    }
  }
  const edges: DimensionSnap[] = [];
  for (const o of openings(doc)) {
    if (!visible.has(o.wallId) || !o.visible) continue;
    const frame = frameOf(doc, o.wallId);
    if (!frame) continue;
    const [from, to] = openingSpan(o);
    for (const edge of ['from', 'to'] as const) {
      for (const side of ['left', 'right'] as const) {
        const point = framePoint(frame, edge === 'from' ? from : to, sideSign(side) * frame.half);
        edges.push({
          anchor: { kind: 'opening', openingId: o.id, edge, side },
          point,
          kind: 'opening',
        });
      }
    }
  }
  const faces: DimensionSnap[] = [];
  for (const wall of shown) {
    const frame = wallFrame(doc, wall);
    if (!frame) continue;
    const { u, v } = toFrame(frame, raw);
    if (u < 0 || u > frame.length) continue;
    const side = v >= 0 ? 'left' : 'right';
    const point = framePoint(frame, u, sideSign(side) * frame.half);
    faces.push({
      anchor: { kind: 'face', wallId: wall.id, side, u: roundMm(u) },
      point,
      kind: 'face',
    });
  }
  for (const tier of [nodes, edges, faces]) {
    const near = nearest(tier, raw, tol);
    if (near) return near;
  }

  const g = options.gridMm;
  const point = g ? { x: Math.round(raw.x / g) * g, y: Math.round(raw.y / g) * g } : raw;
  return { anchor: { kind: 'point', point }, point, kind: 'point' };
}

/* ---------- Criar, alterar ---------- */

export function dimensionLayerId(doc: ProjectDocument): Id | null {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i];
    if (layer?.elementIds.some((id) => doc.elements[id]?.type === 'dimension')) return layer.id;
  }
  return null;
}

/** Insere a cota; `layer` novo (objeto) entra no topo (cotas por cima de tudo). */
export function addDimension(doc: ProjectDocument, layer: Layer | Id, dim: DimensionElement): void {
  const ends = dimensionEnds(doc, dim);
  if (!ends) throw new WallError('Ponta da cota sem referência');
  if (distance(ends[0], ends[1]) < MIN_DIMENSION_MM) throw new WallError('As pontas coincidem');
  let target: Layer | undefined;
  if (typeof layer === 'string') target = doc.layers.find((l) => l.id === layer);
  else {
    doc.layers.push(layer);
    target = doc.layers.at(-1);
  }
  if (!target) throw new WallError('Camada inexistente');
  doc.elements[dim.id] = { ...dim, layerId: target.id };
  target.elementIds.push(dim.id);
}

export function setDimensionOffset(doc: ProjectDocument, id: Id, offsetMm: number): void {
  const dim = doc.elements[id];
  if (dim?.type !== 'dimension') throw new WallError('Cota inexistente');
  dim.offsetMm = roundMm(offsetMm);
}

/* ---------- Vínculo quando o grafo muda ---------- */

/** Posição atual de cada ponta ligada, por cota (guardada antes de mudar o grafo). */
export function dimensionAnchorPoints(doc: ProjectDocument): Map<Id, [Point | null, Point | null]> {
  const map = new Map<Id, [Point | null, Point | null]>();
  for (const dim of dimensions(doc)) {
    map.set(dim.id, [resolveAnchor(doc, dim.start), resolveAnchor(doc, dim.end)]);
  }
  return map;
}

/** Troca um nó por outro (unir cantos). */
export function renameDimensionNode(doc: ProjectDocument, fromId: Id, intoId: Id): void {
  for (const dim of dimensions(doc)) {
    for (const anchor of [dim.start, dim.end]) {
      if (anchor.kind === 'node' && anchor.nodeId === fromId) anchor.nodeId = intoId;
    }
  }
}

/** Liga de novo uma ponta que estava em `p`: a um nó ali, a uma face que passa ali, ou fixa. */
function relink(doc: ProjectDocument, p: Point): DimensionAnchor {
  const node = Object.values(doc.wallNodes).find((n) => distance(n, p) <= SAME_POINT_MM);
  if (node) return { kind: 'node', nodeId: node.id };
  for (const wall of walls(doc)) {
    const frame = wallFrame(doc, wall);
    if (!frame) continue;
    const { u, v } = toFrame(frame, p);
    if (u < -SAME_POINT_MM || u > frame.length + SAME_POINT_MM) continue;
    if (Math.abs(Math.abs(v) - frame.half) <= SAME_POINT_MM) {
      return { kind: 'face', wallId: wall.id, side: v >= 0 ? 'left' : 'right', u: roundMm(u) };
    }
  }
  return { kind: 'point', point: { x: roundMm(p.x), y: roundMm(p.y) } };
}

/**
 * Depois de mudar o grafo (dividir, reunir, unir cantos, apagar): pontas que deixaram de resolver
 * ou mudaram de lugar (a referência mudou, não a geometria) são religadas pelo ponto em que
 * estavam — a um nó, a uma face — ou viram ponto fixo.
 */
export function reconcileDimensions(
  doc: ProjectDocument,
  before: ReadonlyMap<Id, [Point | null, Point | null]>,
): void {
  for (const dim of dimensions(doc)) {
    const was = before.get(dim.id);
    if (!was) continue;
    (['start', 'end'] as const).forEach((key, i) => {
      const p = was[i];
      if (!p) return;
      const now = resolveAnchor(doc, dim[key]);
      if (now && distance(now, p) <= SAME_POINT_MM) return;
      dim[key] = relink(doc, p);
    });
  }
}
