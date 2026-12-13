import { describe, expect, it } from 'vitest';
import {
  normalizeDegrees,
  rectFromCorners,
  rectsIntersect,
  rotatedHalfExtents,
  transformedBounds,
} from './bounds';
import { snapCenterToGrid, snapValue } from './snap';

describe('rotatedHalfExtents / transformedBounds', () => {
  it('sem rotação, é metade da largura e da altura', () => {
    expect(rotatedHalfExtents(4000, 2000, 0)).toEqual({ x: 2000, y: 1000 });
  });

  it('a 90° largura e altura trocam', () => {
    const half = rotatedHalfExtents(4000, 2000, 90);
    expect(half.x).toBeCloseTo(1000);
    expect(half.y).toBeCloseTo(2000);
  });

  it('a 45° o envolvente cresce', () => {
    const half = rotatedHalfExtents(2000, 2000, 45);
    expect(half.x).toBeCloseTo(Math.SQRT2 * 1000);
  });

  it('o retângulo envolvente fica centrado no transform', () => {
    expect(transformedBounds({ x: 500, y: 500, rotationDeg: 0 }, 1000, 600)).toEqual({
      x: 0,
      y: 200,
      width: 1000,
      height: 600,
    });
  });
});

describe('rectsIntersect / rectFromCorners', () => {
  const a = { x: 0, y: 0, width: 100, height: 100 };

  it('detecta sobreposição, encosto e separação', () => {
    expect(rectsIntersect(a, { x: 50, y: 50, width: 100, height: 100 })).toBe(true);
    expect(rectsIntersect(a, { x: 100, y: 0, width: 10, height: 10 })).toBe(true);
    expect(rectsIntersect(a, { x: 101, y: 0, width: 10, height: 10 })).toBe(false);
  });

  it('normaliza cantos em qualquer ordem', () => {
    expect(rectFromCorners({ x: 10, y: 50 }, { x: -20, y: 0 })).toEqual({
      x: -20,
      y: 0,
      width: 30,
      height: 50,
    });
  });
});

describe('snap', () => {
  it('snapValue arredonda para o múltiplo mais próximo', () => {
    expect(snapValue(149, 100)).toBe(100);
    expect(snapValue(151, 100)).toBe(200);
    expect(snapValue(-149, 100)).toBe(-100);
  });

  it('encaixa o canto superior esquerdo do envolvente na grade', () => {
    // Elemento 3 m × 1 m: canto em (1530, 2970) vai para (1500, 3000).
    const center = snapCenterToGrid({ x: 3030, y: 3470 }, { x: 1500, y: 500 }, 100);
    expect(center).toEqual({ x: 3000, y: 3500 });
  });
});

describe('normalizeDegrees', () => {
  it('leva qualquer ângulo para [0, 360)', () => {
    expect(normalizeDegrees(-90)).toBe(270);
    expect(normalizeDegrees(450)).toBe(90);
    expect(normalizeDegrees(360)).toBe(0);
    expect(normalizeDegrees(-1e-12)).toBe(0);
    expect(normalizeDegrees(89.99999999999989)).toBe(90);
    expect(normalizeDegrees(359.99999999)).toBe(0);
  });
});
