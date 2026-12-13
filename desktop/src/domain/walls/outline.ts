import type { ProjectDocument } from '../model/document';
import type { WallElement } from '../model/elements';
import type { Id, Point } from '../model/primitives';
import { walls } from './geometry';

/**
 * Limite de esquadria: se o canto entre duas paredes ficar mais longe do nó que isto × a maior
 * meia espessura (ângulos muito agudos), o canto vira chanfro.
 */
const MITER_LIMIT = 4;
const PARALLEL_EPSILON = 1e-9;

interface Vec {
  x: number;
  y: number;
}

/** Uma parede vista de um nó: direção saindo do nó e meia espessura. */
interface Spoke {
  wallId: Id;
  /** Esta ponta é o início da parede? */
  atStart: boolean;
  dir: Vec;
  perp: Vec;
  angle: number;
  half: number;
}

/** Cantos de uma ponta de parede, vistos saindo do nó: à esquerda (+perp) e à direita (−perp). */
interface EndCorners {
  left: Point;
  right: Point;
}

const add = (p: Point, v: Vec, k: number): Point => ({ x: p.x + v.x * k, y: p.y + v.y * k });
const cross = (a: Vec, b: Vec) => a.x * b.y - a.y * b.x;

/** Interseção das retas p + s·u e q + t·v; null se paralelas. */
function intersect(p: Point, u: Vec, q: Point, v: Vec): Point | null {
  const denom = cross(u, v);
  if (Math.abs(denom) < PARALLEL_EPSILON) return null;
  const s = cross({ x: q.x - p.x, y: q.y - p.y }, v) / denom;
  return add(p, u, s);
}

/**
 * Contorno de cada parede, considerando as junções nos nós (docs/walls.md, "Junções").
 * Devolve um polígono por parede: [início-esq, fim-dir, nó fim, fim-esq, início-dir, nó início],
 * onde esquerda/direita são relativas à direção que sai de cada nó. O próprio nó entra no
 * contorno para que junções em T e cruz fiquem preenchidas no centro.
 */
export function wallOutlines(doc: ProjectDocument): Map<Id, Point[]> {
  const spokes = new Map<Id, Spoke[]>();
  const byId = new Map<Id, WallElement>();

  for (const wall of walls(doc)) {
    const a = doc.wallNodes[wall.startNodeId];
    const b = doc.wallNodes[wall.endNodeId];
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0) continue;
    byId.set(wall.id, wall);
    const dir = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    const half = wall.thicknessMm / 2;
    const fromA: Spoke = spoke(wall.id, true, dir, half);
    const fromB: Spoke = spoke(wall.id, false, { x: -dir.x, y: -dir.y }, half);
    pushTo(spokes, a.id, fromA);
    pushTo(spokes, b.id, fromB);
  }

  // Cantos de cada ponta: chave `${wallId}:${'s'|'e'}`.
  const corners = new Map<string, EndCorners>();
  for (const [nodeId, list] of spokes) {
    const node = doc.wallNodes[nodeId];
    if (!node) continue;
    list.sort((p, q) => p.angle - q.angle);
    const left = new Map<Spoke, Point>();
    const right = new Map<Spoke, Point>();
    if (list.length === 1) {
      const only = list[0];
      if (only) {
        left.set(only, add(node, only.perp, only.half));
        right.set(only, add(node, only.perp, -only.half));
      }
    } else {
      list.forEach((current, i) => {
        // A borda esquerda desta parede encontra a borda direita da próxima (sentido do ângulo).
        const next = list[(i + 1) % list.length];
        if (!next) return;
        const ownLeft = add(node, current.perp, current.half);
        const nextRight = add(node, next.perp, -next.half);
        const corner = intersect(ownLeft, current.dir, nextRight, next.dir);
        const limit = MITER_LIMIT * Math.max(current.half, next.half);
        const usable = corner !== null && Math.hypot(corner.x - node.x, corner.y - node.y) <= limit;
        left.set(current, usable ? corner : ownLeft);
        right.set(next, usable ? corner : nextRight);
      });
    }
    for (const s of list) {
      const l = left.get(s);
      const r = right.get(s);
      if (l && r) corners.set(`${s.wallId}:${s.atStart ? 's' : 'e'}`, { left: l, right: r });
    }
  }

  const outlines = new Map<Id, Point[]>();
  for (const [id, wall] of byId) {
    const start = corners.get(`${id}:s`);
    const end = corners.get(`${id}:e`);
    const a = doc.wallNodes[wall.startNodeId];
    const b = doc.wallNodes[wall.endNodeId];
    if (!start || !end || !a || !b) continue;
    outlines.set(id, [start.left, end.right, b, end.left, start.right, a]);
  }
  return outlines;
}

function spoke(wallId: Id, atStart: boolean, dir: Vec, half: number): Spoke {
  return {
    wallId,
    atStart,
    dir,
    perp: { x: -dir.y, y: dir.x },
    angle: Math.atan2(dir.y, dir.x),
    half,
  };
}

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
