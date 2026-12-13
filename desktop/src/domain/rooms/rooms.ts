import type { ProjectDocument } from '../model/document';
import type { RoomElement, WallElement } from '../model/elements';
import type { Id, Point } from '../model/primitives';
import { roundMm } from '../units/length';
import { walls } from '../walls/geometry';
import { pointInPolygon, signedArea } from './polygon';

/*
 * Ambientes (docs/rooms.md): regiões fechadas do grafo de paredes, contorno pela face interna
 * das paredes (área útil) e manutenção do vínculo quando o grafo muda.
 */

/** Limite de esquadria do contorno interno (como nas junções das paredes). */
const MITER_LIMIT = 4;
const PARALLEL_EPSILON = 1e-9;
const ON_SEGMENT_MM = 1;

export function rooms(doc: ProjectDocument): RoomElement[] {
  return Object.values(doc.elements).filter((e): e is RoomElement => e.type === 'room');
}

const pairKey = (a: Id, b: Id) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Parede entre dois nós (em qualquer sentido), por par. */
function wallsByPair(doc: ProjectDocument): Map<string, WallElement> {
  const map = new Map<string, WallElement>();
  for (const w of walls(doc)) map.set(pairKey(w.startNodeId, w.endNodeId), w);
  return map;
}

/** Vizinhos de cada nó no grafo de paredes. */
function adjacency(doc: ProjectDocument): Map<Id, Set<Id>> {
  const adj = new Map<Id, Set<Id>>();
  const link = (a: Id, b: Id) => {
    const set = adj.get(a) ?? new Set<Id>();
    set.add(b);
    adj.set(a, set);
  };
  for (const w of walls(doc)) {
    link(w.startNodeId, w.endNodeId);
    link(w.endNodeId, w.startNodeId);
  }
  return adj;
}

/**
 * Faces limitadas do grafo de paredes: ciclos de nós em sentido horário na tela (área com sinal
 * positiva). Pontas soltas (paredes que não fecham nada) são ignoradas.
 */
export function wallFaces(doc: ProjectDocument): Id[][] {
  const adj = adjacency(doc);
  // Poda repetida de nós com um só vizinho.
  let pruned = true;
  while (pruned) {
    pruned = false;
    for (const [node, set] of adj) {
      if (set.size > 1) continue;
      for (const other of set) adj.get(other)?.delete(node);
      adj.delete(node);
      pruned = true;
    }
  }
  const angle = (from: Id, to: Id) => {
    const a = doc.wallNodes[from];
    const b = doc.wallNodes[to];
    return a && b ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
  };
  const sorted = new Map<Id, Id[]>();
  for (const [node, set] of adj) {
    sorted.set(
      node,
      [...set].sort((p, q) => angle(node, p) - angle(node, q)),
    );
  }
  const visited = new Set<string>();
  const faces: Id[][] = [];
  for (const [start, neighbors] of sorted) {
    for (const first of neighbors) {
      if (visited.has(`${start}>${first}`)) continue;
      const cycle: Id[] = [];
      let u = start;
      let v = first;
      for (let guard = 0; guard < 10_000; guard++) {
        visited.add(`${u}>${v}`);
        cycle.push(u);
        const around = sorted.get(v) ?? [];
        const back = around.indexOf(u);
        const next = around[(back - 1 + around.length) % around.length];
        if (next === undefined) break;
        u = v;
        v = next;
        if (u === start && v === first) break;
      }
      const poly = cycle
        .map((id) => doc.wallNodes[id])
        .filter((p): p is NonNullable<typeof p> => !!p);
      if (cycle.length >= 3 && signedArea(poly) > 0) faces.push(cycle);
    }
  }
  return faces;
}

/** A menor região fechada por paredes que contém o ponto, ou null. */
export function faceAt(doc: ProjectDocument, point: Point): Id[] | null {
  let best: { cycle: Id[]; area: number } | null = null;
  for (const cycle of wallFaces(doc)) {
    const poly = cycle
      .map((id) => doc.wallNodes[id])
      .filter((p): p is NonNullable<typeof p> => !!p);
    if (!pointInPolygon(point, poly)) continue;
    const area = signedArea(poly);
    if (!best || area < best.area) best = { cycle, area };
  }
  return best?.cycle ?? null;
}

/** Mesmo ciclo (mesmos nós, qualquer rotação)? */
export function sameCycle(a: readonly Id[], b: readonly Id[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

/**
 * Contorno interno de um ciclo de nós: cada lado recua meia espessura da parede dele, para dentro;
 * os cantos são as interseções dos lados recuados (chanfro se o ângulo for agudo demais).
 */
export function innerPolygon(doc: ProjectDocument, nodeIds: readonly Id[]): Point[] {
  const pts = nodeIds.map((id) => doc.wallNodes[id]).filter((p): p is NonNullable<typeof p> => !!p);
  if (pts.length < 3) return pts;
  const byPair = wallsByPair(doc);
  const sign = signedArea(pts) >= 0 ? 1 : -1;
  const n = pts.length;
  const sides = pts.map((p, i) => {
    const q = pts[(i + 1) % n] ?? p;
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const dir = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
    const normal = { x: -dir.y * sign, y: dir.x * sign };
    const wall = byPair.get(pairKey(nodeIds[i] ?? '', nodeIds[(i + 1) % n] ?? ''));
    const half = wall ? wall.thicknessMm / 2 : 0;
    return { origin: { x: p.x + normal.x * half, y: p.y + normal.y * half }, dir, normal, half };
  });
  return pts.map((node, i) => {
    const prev = sides[(i - 1 + n) % n];
    const cur = sides[i];
    if (!prev || !cur) return node;
    const denom = prev.dir.x * cur.dir.y - prev.dir.y * cur.dir.x;
    const fallback = { x: node.x + cur.normal.x * cur.half, y: node.y + cur.normal.y * cur.half };
    if (Math.abs(denom) < PARALLEL_EPSILON) return fallback;
    const dx = cur.origin.x - prev.origin.x;
    const dy = cur.origin.y - prev.origin.y;
    const s = (dx * cur.dir.y - dy * cur.dir.x) / denom;
    const corner = { x: prev.origin.x + prev.dir.x * s, y: prev.origin.y + prev.dir.y * s };
    const limit = MITER_LIMIT * Math.max(prev.half, cur.half, 1);
    return Math.hypot(corner.x - node.x, corner.y - node.y) <= limit ? corner : fallback;
  });
}

/** Polígono do ambiente em mm: o interno, se ligado às paredes; os pontos, se livre. */
export function roomPolygon(doc: ProjectDocument, room: RoomElement): Point[] {
  return room.boundary.kind === 'walls'
    ? innerPolygon(doc, room.boundary.nodeIds)
    : room.boundary.points;
}

/** Polígonos atuais dos ambientes ligados (guardados antes de mudar o grafo). */
export function linkedRoomPolygons(doc: ProjectDocument): Map<Id, Point[]> {
  const map = new Map<Id, Point[]>();
  for (const room of rooms(doc)) {
    if (room.boundary.kind === 'walls') map.set(room.id, roomPolygon(doc, room));
  }
  return map;
}

/** Caminho de paredes de `a` até `b` passando só por nós sobre o segmento a–b (parede dividida). */
function pathAlong(doc: ProjectDocument, adj: Map<Id, Set<Id>>, a: Id, b: Id): Id[] | null {
  const pa = doc.wallNodes[a];
  const pb = doc.wallNodes[b];
  if (!pa || !pb) return null;
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return null;
  const tOf = (id: Id): number | null => {
    const p = doc.wallNodes[id];
    if (!p) return null;
    const t = ((p.x - pa.x) * dx + (p.y - pa.y) * dy) / len2;
    const off = Math.abs((p.x - pa.x) * dy - (p.y - pa.y) * dx) / Math.sqrt(len2);
    return off <= ON_SEGMENT_MM ? t : null;
  };
  const path: Id[] = [];
  let current = a;
  let tCurrent = 0;
  for (let guard = 0; guard < 1000; guard++) {
    if (current === b) return path;
    let best: { id: Id; t: number } | null = null;
    for (const next of adj.get(current) ?? []) {
      const t = tOf(next);
      if (t !== null && t > tCurrent && t <= 1 + 1e-9 && (!best || t < best.t))
        best = { id: next, t };
    }
    if (!best) return null;
    if (best.id !== b) path.push(best.id);
    current = best.id;
    tCurrent = best.t;
  }
  return null;
}

/**
 * Depois de mudar o grafo de paredes: refaz a sequência de nós de cada ambiente ligado (tira nós
 * que sumiram, inclui os de paredes divididas). Se o contorno se rompeu (parede apagada), o ambiente
 * vira polígono livre com o contorno que tinha antes (`before`).
 */
export function reconcileRooms(doc: ProjectDocument, before: ReadonlyMap<Id, Point[]>): void {
  const adj = adjacency(doc);
  for (const room of rooms(doc)) {
    if (room.boundary.kind !== 'walls') continue;
    const ids = room.boundary.nodeIds.filter((id) => id in doc.wallNodes);
    const deduped = ids.filter((id, i) => id !== ids[(i + 1) % ids.length]);
    const cycle: Id[] = [];
    let broken = deduped.length < 3;
    for (let i = 0; !broken && i < deduped.length; i++) {
      const a = deduped[i] ?? '';
      const b = deduped[(i + 1) % deduped.length] ?? '';
      cycle.push(a);
      if (adj.get(a)?.has(b)) continue;
      const path = pathAlong(doc, adj, a, b);
      if (path) cycle.push(...path);
      else broken = true;
    }
    if (!broken && new Set(cycle).size >= 3) {
      room.boundary = { kind: 'walls', nodeIds: cycle };
      continue;
    }
    const points = before.get(room.id);
    if (points && points.length >= 3) {
      room.boundary = {
        kind: 'free',
        points: points.map((p) => ({ x: roundMm(p.x), y: roundMm(p.y) })),
      };
    }
  }
}
