import { OPENING_EPSILON_MM, type ProjectDocument } from '../model/document';
import type { OpeningElement, WallElement } from '../model/elements';
import type { Id, Point } from '../model/primitives';
import { roundMm } from '../units/length';
import { WallError } from './errors';

/*
 * Portas e janelas (docs/openings.md). Uma abertura vive numa parede: posição = distância do nó
 * inicial ao centro, ao longo do eixo. Aqui: referencial da parede, encaixe e validação,
 * vão no contorno e símbolos de desenho.
 */

/** Referencial de uma parede: origem no nó inicial, `dir` ao longo do eixo, `perp` à esquerda. */
export interface WallFrame {
  origin: Point;
  dir: Point;
  perp: Point;
  length: number;
  half: number;
}

export function wallFrame(doc: ProjectDocument, wall: WallElement): WallFrame | null {
  const a = doc.wallNodes[wall.startNodeId];
  const b = doc.wallNodes[wall.endNodeId];
  if (!a || !b) return null;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length === 0) return null;
  const dir = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  return { origin: a, dir, perp: { x: -dir.y, y: dir.x }, length, half: wall.thicknessMm / 2 };
}

/** Ponto do referencial: `u` ao longo do eixo, `v` para a esquerda. */
export function framePoint(f: WallFrame, u: number, v: number): Point {
  return {
    x: f.origin.x + f.dir.x * u + f.perp.x * v,
    y: f.origin.y + f.dir.y * u + f.perp.y * v,
  };
}

/** Coordenadas (u, v) de um ponto no referencial. */
export function toFrame(f: WallFrame, p: Point): { u: number; v: number } {
  const dx = p.x - f.origin.x;
  const dy = p.y - f.origin.y;
  return { u: dx * f.dir.x + dy * f.dir.y, v: dx * f.perp.x + dy * f.perp.y };
}

export function openings(doc: ProjectDocument): OpeningElement[] {
  return Object.values(doc.elements).filter((e): e is OpeningElement => e.type === 'opening');
}

export function openingsOnWall(doc: ProjectDocument, wallId: Id): OpeningElement[] {
  return openings(doc).filter((o) => o.wallId === wallId);
}

/** Trecho [de, até] do eixo ocupado pela abertura. */
export function openingSpan(o: Pick<OpeningElement, 'offsetMm' | 'widthMm'>): [number, number] {
  return [o.offsetMm - o.widthMm / 2, o.offsetMm + o.widthMm / 2];
}

/** Motivo pelo qual a abertura não pode ficar ali, ou null. */
export function openingProblem(
  doc: ProjectDocument,
  wall: WallElement,
  offsetMm: number,
  widthMm: number,
  ignoreId?: Id,
): string | null {
  const frame = wallFrame(doc, wall);
  if (!frame) return 'Parede inválida';
  const [from, to] = openingSpan({ offsetMm, widthMm });
  if (from < -OPENING_EPSILON_MM || to > frame.length + OPENING_EPSILON_MM) {
    return 'Não cabe nesta parede';
  }
  const overlaps = openingsOnWall(doc, wall.id).some((o) => {
    if (o.id === ignoreId) return false;
    const [f, t] = openingSpan(o);
    return from < t - OPENING_EPSILON_MM && to > f + OPENING_EPSILON_MM;
  });
  return overlaps ? 'Sobrepõe outra porta ou janela' : null;
}

/** Insere a abertura na camada da parede (logo acima dela). Lança WallError se não couber. */
export function placeOpening(doc: ProjectDocument, opening: OpeningElement): void {
  const wall = doc.elements[opening.wallId];
  if (wall?.type !== 'wall') throw new WallError('Parede inexistente');
  const problem = openingProblem(doc, wall, opening.offsetMm, opening.widthMm);
  if (problem) throw new WallError(problem);
  const layer = doc.layers.find((l) => l.id === wall.layerId);
  if (!layer) throw new WallError('Camada da parede não existe');
  doc.elements[opening.id] = { ...opening, layerId: wall.layerId };
  layer.elementIds.splice(layer.elementIds.indexOf(wall.id) + 1, 0, opening.id);
}

/** Limites aceitos na edição (mm). */
export const OPENING_LIMITS = { minWidth: 100, minHeight: 100 } as const;

export interface OpeningPatch {
  offsetMm?: number;
  widthMm?: number;
  heightMm?: number;
  sillHeightMm?: number;
  hinge?: OpeningElement['hinge'];
  swing?: OpeningElement['swing'];
  style?: OpeningElement['style'];
}

/**
 * Altera uma abertura. Recusa (WallError) medidas fora dos limites, abertura que não cabe ou
 * sobrepõe outra, e topo (peitoril + altura) acima da altura da parede.
 */
export function updateOpening(doc: ProjectDocument, id: Id, patch: OpeningPatch): void {
  const opening = doc.elements[id];
  if (opening?.type !== 'opening') throw new WallError('Porta ou janela inexistente');
  const wall = doc.elements[opening.wallId];
  if (wall?.type !== 'wall') throw new WallError('Parede inexistente');
  const next = { ...opening, ...patch };
  if (next.kind === 'window' && next.style !== 'single')
    throw new WallError('Janela não tem modelo');
  if (!(next.widthMm >= OPENING_LIMITS.minWidth)) throw new WallError('Largura mínima: 10 cm');
  if (!(next.heightMm >= OPENING_LIMITS.minHeight)) throw new WallError('Altura mínima: 10 cm');
  if (!(next.sillHeightMm >= 0)) throw new WallError('O peitoril não pode ser negativo');
  if (next.sillHeightMm + next.heightMm > wall.heightMm + OPENING_EPSILON_MM) {
    throw new WallError('Passa da altura da parede');
  }
  const problem = openingProblem(doc, wall, next.offsetMm, next.widthMm, id);
  if (problem) throw new WallError(problem);
  opening.offsetMm = roundMm(next.offsetMm);
  opening.widthMm = roundMm(next.widthMm);
  opening.heightMm = roundMm(next.heightMm);
  opening.sillHeightMm = roundMm(next.sillHeightMm);
  opening.hinge = next.hinge;
  opening.swing = next.swing;
  opening.style = next.style;
}

/** Comprimento da parede de uma abertura (para converter distâncias até as pontas). */
export function hostLength(doc: ProjectDocument, opening: OpeningElement): number {
  const wall = doc.elements[opening.wallId];
  const frame = wall?.type === 'wall' ? wallFrame(doc, wall) : null;
  return frame?.length ?? 0;
}

/** Depois de mudar a geometria: toda abertura ainda cabe na parede dela? */
export function assertOpeningsFit(doc: ProjectDocument): void {
  for (const o of openings(doc)) {
    const wall = doc.elements[o.wallId];
    if (wall?.type !== 'wall' || openingProblem(doc, wall, o.offsetMm, o.widthMm, o.id)) {
      throw new WallError('Uma porta ou janela não caberia mais na parede');
    }
  }
}

/** Centro de cada abertura das paredes indicadas (para religar depois de dividir/reunir). */
export function openingCenters(doc: ProjectDocument, wallIds: readonly Id[]): Map<Id, Point> {
  const centers = new Map<Id, Point>();
  for (const wallId of wallIds) {
    const wall = doc.elements[wallId];
    const frame = wall?.type === 'wall' ? wallFrame(doc, wall) : null;
    if (!frame) continue;
    for (const o of openingsOnWall(doc, wallId))
      centers.set(o.id, framePoint(frame, o.offsetMm, 0));
  }
  return centers;
}

/** Religa aberturas à parede (entre `wallIds`) cujo eixo contém o centro delas. */
export function reattachOpenings(
  doc: ProjectDocument,
  centers: ReadonlyMap<Id, Point>,
  wallIds: readonly Id[],
): void {
  for (const [id, center] of centers) {
    const opening = doc.elements[id];
    if (opening?.type !== 'opening') continue;
    const host = wallIds
      .map((wid) => doc.elements[wid])
      .filter((w): w is WallElement => w?.type === 'wall')
      .map((w) => ({ w, f: wallFrame(doc, w) }))
      .find(({ f }) => {
        if (!f) return false;
        const { u, v } = toFrame(f, center);
        return Math.abs(v) < 1 && u >= -OPENING_EPSILON_MM && u <= f.length + OPENING_EPSILON_MM;
      });
    if (!host?.f) throw new WallError('Porta ou janela ficou fora da parede');
    opening.wallId = host.w.id;
    opening.offsetMm = roundMm(toFrame(host.f, center).u);
  }
}

/** Ids das aberturas das paredes indicadas (para apagar junto). */
export function openingIdsOf(doc: ProjectDocument, wallIds: Iterable<Id>): Id[] {
  const set = new Set(wallIds);
  return openings(doc)
    .filter((o) => set.has(o.wallId))
    .map((o) => o.id);
}

/* ---------- Vão no contorno ---------- */

/** Recorta o polígono, ficando com a parte em que `sign·(u − c) ≥ 0` (Sutherland–Hodgman). */
function clip(poly: Point[], f: WallFrame, c: number, sign: 1 | -1): Point[] {
  const side = (p: Point) => sign * (toFrame(f, p).u - c);
  const out: Point[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (!q) return;
    const sp = side(p);
    const sq = side(q);
    if (sp >= 0) out.push(p);
    if (sp >= 0 !== sq >= 0) {
      const t = sp / (sp - sq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  });
  return out;
}

/**
 * Contorno da parede em pedaços, com um vão em cada abertura. Sem aberturas: o próprio contorno.
 */
export function cutOutline(
  outline: Point[],
  frame: WallFrame,
  spans: readonly [number, number][],
): Point[][] {
  if (spans.length === 0) return [outline];
  const sorted = [...spans].sort((p, q) => p[0] - q[0]);
  const pieces: Point[][] = [];
  let lower: number | null = null;
  for (const [from, to] of sorted) {
    let piece = clip(outline, frame, from, -1);
    if (lower !== null) piece = clip(piece, frame, lower, 1);
    if (piece.length >= 3) pieces.push(piece);
    lower = to;
  }
  if (lower !== null) {
    const last = clip(outline, frame, lower, 1);
    if (last.length >= 3) pieces.push(last);
  }
  return pieces;
}

/* ---------- Símbolos ---------- */

const ARC_STEPS = 24;

/** Espessura (mm) das folhas de correr no símbolo e quanto passam do vão quando fechadas. */
export const SLIDING_LEAF_MM = 40;
export const SLIDING_OVERLAP_MM = 50;

/** Folha de giro: aberta a 90° na dobradiça `hingeU`, com o arco até `freeU`, na face `s`. */
function swingLeaf(f: WallFrame, hingeU: number, freeU: number, s: number): Point[][] {
  const width = Math.abs(freeU - hingeU);
  const towardFree = Math.sign(freeU - hingeU);
  const arc: Point[] = [];
  for (let i = 0; i <= ARC_STEPS; i++) {
    const angle = (Math.PI / 2) * (i / ARC_STEPS);
    arc.push(
      framePoint(
        f,
        hingeU + towardFree * width * Math.sin(angle),
        s * (f.half + width * Math.cos(angle)),
      ),
    );
  }
  return [[framePoint(f, hingeU, s * f.half), framePoint(f, hingeU, s * (f.half + width))], arc];
}

/** Retângulo fechado no referencial (u0..u1 ao longo do eixo, v0..v1 na espessura). */
function frameRect(f: WallFrame, u0: number, u1: number, v0: number, v1: number): Point[] {
  return [
    framePoint(f, u0, v0),
    framePoint(f, u1, v0),
    framePoint(f, u1, v1),
    framePoint(f, u0, v1),
    framePoint(f, u0, v0),
  ];
}

/** Seta ao longo do eixo, de `u0` até `u1`, na altura `v` (sentido em que a folha corre). */
function arrow(f: WallFrame, u0: number, u1: number, v: number): Point[][] {
  const d = Math.sign(u1 - u0);
  const head = Math.min(80, Math.abs(u1 - u0) / 3);
  return [
    [framePoint(f, u0, v), framePoint(f, u1, v)],
    [
      framePoint(f, u1 - d * head, v + head / 2),
      framePoint(f, u1, v),
      framePoint(f, u1 - d * head, v - head / 2),
    ],
  ];
}

/**
 * Linhas do símbolo, em mm do documento (docs/openings.md). Janela: as duas faces e a linha do
 * vidro. Porta de abrir: folha a 90° e o arco do giro (uma ou duas folhas). Portas de correr: a
 * folha fechada (na face da parede, dentro dela ou em dois trilhos) e a seta do sentido.
 */
export function openingSymbol(frame: WallFrame, o: OpeningElement): Point[][] {
  const [from, to] = openingSpan(o);
  const h = frame.half;
  if (o.kind === 'window') {
    return [
      [framePoint(frame, from, h), framePoint(frame, to, h)],
      [framePoint(frame, from, 0), framePoint(frame, to, 0)],
      [framePoint(frame, from, -h), framePoint(frame, to, -h)],
    ];
  }
  const s = o.swing === 'left' ? 1 : -1;
  const toStart = o.hinge === 'start';
  const mid = (from + to) / 2;
  const t = SLIDING_LEAF_MM;
  const lap = SLIDING_OVERLAP_MM;
  const reach = o.widthMm * 0.35;
  switch (o.style) {
    case 'single':
      return swingLeaf(frame, toStart ? from : to, toStart ? to : from, s);
    case 'double':
      return [...swingLeaf(frame, from, mid, s), ...swingLeaf(frame, to, mid, s)];
    case 'sliding': {
      // Folha na face da parede, passando um pouco do vão; seta mais para fora.
      const leaf = frameRect(frame, from - lap, to + lap, s * h, s * (h + t));
      const end = toStart ? mid - reach : mid + reach;
      return [leaf, ...arrow(frame, mid, end, s * (h + t + 60))];
    }
    case 'pocket': {
      // Folha no meio da parede e o vão dentro dela (até uma largura além do batente).
      const leaf = frameRect(frame, from, to, -t / 2, t / 2);
      const pocket = toStart ? [from - o.widthMm, from] : [to, to + o.widthMm];
      const [p0 = from, p1 = to] = pocket;
      return [
        leaf,
        [framePoint(frame, p0, t / 2 + 10), framePoint(frame, p1, t / 2 + 10)],
        [framePoint(frame, p0, -t / 2 - 10), framePoint(frame, p1, -t / 2 - 10)],
        ...arrow(frame, mid, toStart ? mid - reach : mid + reach, h + 60),
      ];
    }
    case 'sliding-double': {
      // Duas folhas em trilhos paralelos, sobrepostas no meio; cada uma corre por cima da outra.
      const v = Math.min(h / 2, t);
      const a0 = from + o.widthMm * 0.1;
      const b0 = to - o.widthMm * 0.1;
      return [
        frameRect(frame, from, mid + lap / 2, v - t / 2, v + t / 2),
        frameRect(frame, mid - lap / 2, to, -v - t / 2, -v + t / 2),
        ...arrow(frame, a0, a0 + reach * 0.7, h + 60),
        ...arrow(frame, b0, b0 - reach * 0.7, -h - 60),
      ];
    }
  }
}
