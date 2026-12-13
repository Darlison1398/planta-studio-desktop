import { describe, expect, it } from 'vitest';
import { detectionSchema } from './TauriVisionService';

describe('resposta da detecção', () => {
  const ok = {
    width: 600,
    height: 400,
    wallThicknessPx: 12,
    segments: [{ x1: 1, y1: 2, x2: 300, y2: 2, thickness: 12 }],
    elapsedMs: 30,
  };
  it('aceita a resposta válida e recusa valores impossíveis', () => {
    expect(detectionSchema.safeParse(ok).success).toBe(true);
    expect(detectionSchema.safeParse({ ...ok, width: 0 }).success).toBe(false);
    expect(
      detectionSchema.safeParse({ ...ok, segments: [{ ...ok.segments[0], x1: Infinity }] }).success,
    ).toBe(false);
    expect(
      detectionSchema.safeParse({ ...ok, segments: [{ ...ok.segments[0], thickness: 0 }] }).success,
    ).toBe(false);
  });
});
