import type { ProjectDocument, WallNode } from '../model/document';
import type { WallElement } from '../model/elements';
import type { Id, Point } from '../model/primitives';

/*
 * Geometria do grafo de paredes (docs/walls.md). Funções puras sobre o documento.
 * Coordenadas em mm, com Y para baixo (como na tela).
 */

export interface WallSegment {
  wall: WallElement;
  start: WallNode;
  end: WallNode;
}

export function wallSegment(doc: ProjectDocument, wall: WallElement): WallSegment | null {
  const start = doc.wallNodes[wall.startNodeId];
  const end = doc.wallNodes[wall.endNodeId];
  return start && end ? { wall, start, end } : null;
}

export function walls(doc: ProjectDocument): WallElement[] {
  return Object.values(doc.elements).filter((e): e is WallElement => e.type === 'wall');
}

export function wallsAtNode(doc: ProjectDocument, nodeId: Id): WallElement[] {
  return walls(doc).filter((w) => w.startNodeId === nodeId || w.endNodeId === nodeId);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Ponto mais próximo de `p` no segmento a–b e a posição relativa `t` (0 = a, 1 = b). */
export function projectOnSegment(p: Point, a: Point, b: Point): { point: Point; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const raw = lengthSq === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq;
  const t = Math.min(1, Math.max(0, raw));
  return { point: { x: a.x + dx * t, y: a.y + dy * t }, t };
}

/**
 * Restringe `to` a uma direção múltipla de `stepDeg` a partir de `from`, mantendo o comprimento
 * projetado nessa direção (Shift ao desenhar).
 */
export function constrainAngle(from: Point, to: Point, stepDeg = 45): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return to;
  const step = (stepDeg * Math.PI) / 180;
  const angle = Math.round(Math.atan2(dy, dx) / step) * step;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const length = dx * ux + dy * uy;
  return { x: from.x + ux * length, y: from.y + uy * length };
}

/** Ponto a `length` mm de `from`, na direção de `toward` (ou +X se coincidirem). */
export function pointAtDistance(from: Point, toward: Point, length: number): Point {
  const d = distance(from, toward);
  const ux = d === 0 ? 1 : (toward.x - from.x) / d;
  const uy = d === 0 ? 0 : (toward.y - from.y) / d;
  return { x: from.x + ux * length, y: from.y + uy * length };
}
