import { normalizeDegrees } from '../geometry/bounds';
import type { ProjectDocument } from '../model/document';
import type { Point } from '../model/primitives';
import { roundMm } from '../units/length';
import { walls } from '../walls/geometry';
import { framePoint, toFrame, wallFrame, type WallFrame } from '../walls/openings';

/*
 * Encostar móveis na parede (docs/furniture.md). As costas do móvel ficam em y local = −d/2
 * (o lado y = 0 do desenho normalizado); com rotação θ (horária, y para baixo) as costas
 * apontam para (sen θ, −cos θ).
 */

export interface FurnitureSize {
  widthMm: number;
  depthMm: number;
}

export interface WallSnap {
  center: Point;
  rotationDeg: number;
}

interface Placed {
  frame: WallFrame;
  center: Point;
  rotationDeg: number;
}

/** Cantos do móvel (mm) para centro, rotação e tamanho. */
function corners(center: Point, rotationDeg: number, { widthMm: w, depthMm: d }: FurnitureSize) {
  const t = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([x = 0, y = 0]) => ({ x: center.x + x * c - y * s, y: center.y + x * s + y * c }));
}

function visibleWalls(doc: ProjectDocument) {
  const shown = new Set<string>();
  for (const layer of doc.layers) {
    if (layer.visible) for (const id of layer.elementIds) shown.add(id);
  }
  return walls(doc).filter((w) => w.visible && shown.has(w.id));
}

/**
 * Com o centro do móvel em `cursor`: se as costas ficariam a até `toleranceMm` de uma face de
 * parede (ou o móvel já entra na parede, até o centro), encosta as costas na face, de frente para
 * o ambiente, e — se um lado ficar perto de uma parede perpendicular — encosta também no canto.
 * Null quando não há parede perto.
 */
export function snapFurnitureToWall(
  doc: ProjectDocument,
  size: FurnitureSize,
  cursor: Point,
  toleranceMm: number,
): WallSnap | null {
  const candidates = visibleWalls(doc)
    .map((wall) => wallFrame(doc, wall))
    .filter((f): f is WallFrame => !!f && f.length > 0);

  let best: (Placed & { gap: number }) | null = null;
  for (const frame of candidates) {
    const { u, v } = toFrame(frame, cursor);
    if (u < 0 || u > frame.length) continue;
    const gap = Math.abs(v) - frame.half - size.depthMm / 2;
    if (gap > toleranceMm || gap < -size.depthMm / 2 - frame.half) continue;
    if (best && Math.abs(gap) >= Math.abs(best.gap)) continue;
    const side = v >= 0 ? 1 : -1;
    // Costas apontando para a parede: −side · perp.
    const back = { x: -side * frame.perp.x, y: -side * frame.perp.y };
    const rotationDeg = normalizeDegrees(roundMm((Math.atan2(back.x, -back.y) * 180) / Math.PI));
    const room = size.widthMm / 2;
    const along =
      frame.length >= size.widthMm ? Math.min(Math.max(u, room), frame.length - room) : u;
    const center = framePoint(frame, along, side * (frame.half + size.depthMm / 2));
    best = { frame, center, rotationDeg, gap };
  }
  if (!best) return null;

  // Canto: um lado do móvel perto de uma parede perpendicular encosta nela.
  let shift: Point | null = null;
  let shiftGap = toleranceMm;
  const box = corners(best.center, best.rotationDeg, size);
  for (const other of candidates) {
    if (other === best.frame) continue;
    if (Math.abs(other.dir.x * best.frame.dir.x + other.dir.y * best.frame.dir.y) > 0.01) continue;
    const coords = box.map((p) => toFrame(other, p));
    const us = coords.map((c) => c.u);
    if (Math.max(...us) < 0 || Math.min(...us) > other.length) continue;
    const vs = coords.map((c) => c.v);
    const vMin = Math.min(...vs);
    const vMax = Math.max(...vs);
    // Do lado + (acima da face +half) ou do lado − (abaixo da face −half).
    for (const gap of [vMin - other.half, -other.half - vMax]) {
      if (Math.abs(gap) > shiftGap) continue;
      const sign = gap === vMin - other.half ? -1 : 1;
      shiftGap = Math.abs(gap);
      shift = { x: other.perp.x * sign * gap, y: other.perp.y * sign * gap };
    }
  }
  const center = shift ? { x: best.center.x + shift.x, y: best.center.y + shift.y } : best.center;
  return {
    center: { x: roundMm(center.x), y: roundMm(center.y) },
    rotationDeg: best.rotationDeg,
  };
}
