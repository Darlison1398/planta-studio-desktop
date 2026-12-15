import { describe, expect, it } from 'vitest';
import {
  EYE_MM,
  MAX_PITCH,
  RUN_MM_S,
  WALK_MM_S,
  forwardOf,
  look,
  lookAngles,
  walkStep,
  walkTarget,
  type WalkState,
} from './walk';

const at = (yaw = 0, pitch = 0): WalkState => ({ x: 0, y: 0, yaw, pitch });

describe('caminhada', () => {
  it('yaw 0 olha para o alto da planta (−y); 90° à esquerda olha para −x', () => {
    expect(forwardOf(0).x).toBeCloseTo(0);
    expect(forwardOf(0).y).toBeCloseTo(-1);
    expect(forwardOf(Math.PI / 2).x).toBeCloseTo(-1);
  });

  it('anda 1,4 m/s, corre 3 m/s; diagonal não é mais rápida', () => {
    expect(walkStep(at(), { forward: 1, strafe: 0, run: false }, 1, []).y).toBeCloseTo(-WALK_MM_S);
    expect(walkStep(at(), { forward: 1, strafe: 0, run: true }, 1, []).y).toBeCloseTo(-RUN_MM_S);
    const d = walkStep(at(), { forward: 1, strafe: 1, run: false }, 1, []);
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(WALK_MM_S);
    expect(d.x).toBeGreaterThan(0); // direita = +x olhando para −y
  });

  it('o olhar gira com o mouse e não passa de 85° para cima ou para baixo', () => {
    const s = look(at(), 100, -10_000);
    expect(s.yaw).toBeLessThan(0); // mouse para a direita vira à direita
    expect(s.pitch).toBeCloseTo(MAX_PITCH);
  });

  it('ângulos e alvo são inversos: salvar e reabrir a vista olha para o mesmo lugar', () => {
    const s: WalkState = { x: 500, y: 300, yaw: 0.7, pitch: -0.2 };
    const target = walkTarget(s);
    const angles = lookAngles({ x: s.x, y: s.y, z: EYE_MM }, target);
    expect(angles.yaw).toBeCloseTo(s.yaw);
    expect(angles.pitch).toBeCloseTo(s.pitch);
  });
});
