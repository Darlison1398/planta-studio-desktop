import type { Point } from '../model/primitives';
import type { Point3 } from '../model/views';
import { slideMove, type Blocker } from './collision';

/*
 * Caminhada em 1ª pessoa (docs/3d.md), em mm da planta. `yaw` gira em volta do eixo vertical
 * (0 = olhando para −y, o "alto" da planta; positivo vira à esquerda), `pitch` olha para cima
 * (positivo) ou para baixo. É a mesma convenção da câmera do three.js (Euler 'YXZ').
 */

/** Altura dos olhos (mm). */
export const EYE_MM = 1600;
/** Velocidades (mm/s): andando e correndo (Shift). */
export const WALK_MM_S = 1400;
export const RUN_MM_S = 3000;
/** Quanto o olhar gira por pixel de mouse (rad). */
export const LOOK_RAD_PER_PX = 0.0025;
/** Limite do olhar para cima/baixo (rad), para não virar de cabeça para baixo. */
export const MAX_PITCH = (85 * Math.PI) / 180;

export interface WalkState {
  x: number;
  y: number;
  yaw: number;
  pitch: number;
}

/** Teclas pressionadas: frente/trás e lados de −1 a 1, e se está correndo. */
export interface WalkInput {
  forward: number;
  strafe: number;
  run: boolean;
}

/** Direção "para frente" na planta (unitária). */
export function forwardOf(yaw: number): Point {
  return { x: -Math.sin(yaw), y: -Math.cos(yaw) };
}

/** Direção "para a direita" na planta (unitária). */
export function rightOf(yaw: number): Point {
  return { x: Math.cos(yaw), y: -Math.sin(yaw) };
}

/** Um quadro de caminhada: anda pela entrada durante `dt` segundos, deslizando nos bloqueios. */
export function walkStep(
  s: WalkState,
  input: WalkInput,
  dt: number,
  list: readonly Blocker[],
): WalkState {
  const f = forwardOf(s.yaw);
  const r = rightOf(s.yaw);
  let dx = f.x * input.forward + r.x * input.strafe;
  let dy = f.y * input.forward + r.y * input.strafe;
  const len = Math.hypot(dx, dy);
  if (len === 0) return s;
  // Diagonal não anda mais rápido.
  const step = ((input.run ? RUN_MM_S : WALK_MM_S) * dt) / Math.max(len, 1);
  dx *= step;
  dy *= step;
  const next = slideMove({ x: s.x, y: s.y }, { x: dx, y: dy }, list);
  return { ...s, x: next.x, y: next.y };
}

/** Gira o olhar pelo movimento do mouse (pixels). */
export function look(s: WalkState, dxPx: number, dyPx: number): WalkState {
  const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, s.pitch - dyPx * LOOK_RAD_PER_PX));
  return { ...s, yaw: s.yaw - dxPx * LOOK_RAD_PER_PX, pitch };
}

/** Ângulos de quem está em `from` olhando para `to`. */
export function lookAngles(from: Point3, to: Point3): { yaw: number; pitch: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const flat = Math.hypot(dx, dy);
  if (flat === 0 && dz === 0) return { yaw: 0, pitch: 0 };
  const pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, Math.atan2(dz, flat)));
  return { yaw: flat === 0 ? 0 : Math.atan2(-dx, -dy), pitch };
}

/** Ponto 1 m à frente dos olhos (o "alvo" salvo numa vista de caminhada). */
export function walkTarget(s: WalkState): Point3 {
  const f = forwardOf(s.yaw);
  const c = Math.cos(s.pitch);
  return {
    x: s.x + f.x * c * 1000,
    y: s.y + f.y * c * 1000,
    z: EYE_MM + Math.sin(s.pitch) * 1000,
  };
}
