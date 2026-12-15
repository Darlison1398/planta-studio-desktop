import type { Point } from '../model/primitives';
import { pointInPolygon } from '../rooms/polygon';
import type { Scene3D } from './scene';

/*
 * Colisão da caminhada em 1ª pessoa (docs/3d.md), na planta (2D, mm): a pessoa é um círculo e
 * bate em tudo o que ocupa a faixa do corpo — paredes, peitoris, batentes, folhas de porta,
 * vidros e móveis. Vergas (acima da cabeça), pisos e o piso do box (degrau) não bloqueiam.
 */

/** Altura até onde o corpo ocupa (mm): peças que começam acima disto passam por cima. */
export const BODY_MM = 1800;
/** Degrau que se sobe sem bater (mm): peças que terminam abaixo disto não bloqueiam. */
export const STEP_MM = 150;
/** Raio do corpo (mm). */
export const BODY_RADIUS_MM = 200;

export interface Blocker {
  polygon: Point[];
  /** Caixa do polígono, para descartar rápido. */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Polígonos que bloqueiam a passagem. A tinta fica de fora: está colada na parede. */
export function blockers(scene: Scene3D): Blocker[] {
  return scene.prisms
    .filter((p) => p.part !== 'paint' && p.bottomMm < BODY_MM && p.topMm > STEP_MM)
    .map((p) => {
      const xs = p.polygon.map((q) => q.x);
      const ys = p.polygon.map((q) => q.y);
      return {
        polygon: p.polygon,
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
      };
    });
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** O círculo de centro `p` e raio `r` encosta em algum bloqueio? */
export function collides(p: Point, r: number, list: readonly Blocker[]): boolean {
  return list.some((b) => {
    if (p.x + r < b.minX || p.x - r > b.maxX || p.y + r < b.minY || p.y - r > b.maxY) return false;
    if (pointInPolygon(p, b.polygon)) return true;
    return b.polygon.some((a, i) => {
      const next = b.polygon[(i + 1) % b.polygon.length] ?? a;
      return distanceToSegment(p, a, next) < r;
    });
  });
}

/**
 * Anda de `from` por `delta`, deslizando ao bater: tenta o passo inteiro, depois só em x, depois
 * só em y. Já preso (começou dentro de algo), anda livre para conseguir sair.
 */
export function slideMove(
  from: Point,
  delta: Point,
  list: readonly Blocker[],
  r = BODY_RADIUS_MM,
): Point {
  if (collides(from, r, list)) return { x: from.x + delta.x, y: from.y + delta.y };
  const full = { x: from.x + delta.x, y: from.y + delta.y };
  if (!collides(full, r, list)) return full;
  const onlyX = { x: from.x + delta.x, y: from.y };
  if (delta.x !== 0 && !collides(onlyX, r, list)) return onlyX;
  const onlyY = { x: from.x, y: from.y + delta.y };
  if (delta.y !== 0 && !collides(onlyY, r, list)) return onlyY;
  return from;
}

/**
 * Direção (yaw da caminhada, ver walk.ts) com mais espaço livre a partir de `p`: testa 16
 * direções, andando em passos de 10 cm até bater (no máximo 10 m). Para começar a caminhada
 * olhando para dentro do cômodo, e não para um canto.
 */
export function bestHeading(p: Point, list: readonly Blocker[], r = BODY_RADIUS_MM): number {
  let best = 0;
  let bestFree = -1;
  for (let i = 0; i < 16; i++) {
    const yaw = (i / 16) * 2 * Math.PI;
    const dir = { x: -Math.sin(yaw), y: -Math.cos(yaw) };
    let free = 0;
    while (free < 10_000) {
      const next = free + 100;
      if (collides({ x: p.x + dir.x * next, y: p.y + dir.y * next }, r, list)) break;
      free = next;
    }
    if (free > bestFree) {
      bestFree = free;
      best = yaw;
    }
  }
  return best;
}

/** Primeiro ponto livre da lista (para começar a caminhada), ou null. */
export function firstFree(
  candidates: readonly Point[],
  list: readonly Blocker[],
  r = BODY_RADIUS_MM,
): Point | null {
  return candidates.find((p) => !collides(p, r, list)) ?? null;
}
