import type { ProjectDocument } from '../model/document';
import type { RoomElement, WallElement } from '../model/elements';
import type { Point } from '../model/primitives';
import { innerPolygon } from '../rooms/rooms';
import { walls } from '../walls/geometry';
import { framePoint, openingsOnWall, openingSpan, toFrame, wallFrame } from '../walls/openings';
import type { Prism } from './scene';

/*
 * Pintura das paredes de um ambiente (docs/3d.md): uma lâmina fina colada em cada face interna,
 * com os mesmos vãos da parede. Assim cada lado de uma parede pode ter a cor do seu cômodo.
 */

/** Espessura da lâmina de tinta (mm): fina o bastante para não aparecer, sem brigar com a face. */
export const PAINT_MM = 2;

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Lâminas de tinta do ambiente; vazio se não tem cor ou não está ligado às paredes. */
export function paintPrisms(
  doc: ProjectDocument,
  room: RoomElement,
  isWallShown: (wall: WallElement) => boolean = () => true,
): Prism[] {
  if (!room.wallColor || room.boundary.kind !== 'walls') return [];
  const color = room.wallColor;
  const nodeIds = room.boundary.nodeIds;
  const corners = innerPolygon(doc, nodeIds);
  if (corners.length !== nodeIds.length) return [];
  const byPair = new Map<string, WallElement>();
  for (const w of walls(doc)) byPair.set(pairKey(w.startNodeId, w.endNodeId), w);

  const out: Prism[] = [];
  const n = nodeIds.length;
  for (let i = 0; i < n; i++) {
    const wall = byPair.get(pairKey(nodeIds[i] ?? '', nodeIds[(i + 1) % n] ?? ''));
    const a = corners[i];
    const b = corners[(i + 1) % n];
    const f = wall ? wallFrame(doc, wall) : null;
    if (!wall || !f || !a || !b || !isWallShown(wall)) continue;
    const pa = toFrame(f, a);
    const pb = toFrame(f, b);
    const u0 = Math.min(pa.u, pb.u);
    const u1 = Math.max(pa.u, pb.u);
    // Face do lado do cômodo: v = ±meia espessura; a lâmina cresce para dentro do cômodo.
    const face = pa.v >= 0 ? f.half : -f.half;
    const inward = face + Math.sign(face || 1) * PAINT_MM;
    const top = wall.heightMm;
    const slab = (from: number, to: number, bottom: number, upTo: number) => {
      if (to - from <= 0 || upTo - bottom <= 0) return;
      const polygon: Point[] = [
        framePoint(f, from, face),
        framePoint(f, to, face),
        framePoint(f, to, inward),
        framePoint(f, from, inward),
      ];
      out.push({
        sourceId: room.id,
        part: 'paint',
        material: 'wall',
        color,
        polygon,
        bottomMm: bottom,
        topMm: upTo,
      });
    };

    let cursor = u0;
    const spans = openingsOnWall(doc, wall.id)
      .map((o) => ({ o, span: openingSpan(o) }))
      .sort((p, q) => p.span[0] - q.span[0]);
    for (const { o, span } of spans) {
      const from = Math.max(span[0], u0);
      const to = Math.min(span[1], u1);
      if (to <= from) continue;
      slab(cursor, from, 0, top);
      slab(from, to, 0, Math.min(o.sillHeightMm, top));
      slab(from, to, Math.min(o.sillHeightMm + o.heightMm, top), top);
      cursor = to;
    }
    slab(cursor, u1, 0, top);
  }
  return out;
}
