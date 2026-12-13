import { describe, expect, it } from 'vitest';
import { gridSpacing, scaleBar } from './grid';

describe('gridSpacing', () => {
  it('em 100%: linhas a cada 10 cm, destaque a cada 1 m', () => {
    expect(gridSpacing(0.1)).toEqual({ minorMm: 100, majorMm: 1000 });
  });

  it('aproximando, a grade fica mais fina', () => {
    expect(gridSpacing(1)).toEqual({ minorMm: 10, majorMm: 100 });
  });

  it('afastando, a grade fica mais larga e nunca fica densa demais', () => {
    for (const scale of [0.05, 0.01, 0.005, 0.0001]) {
      const { minorMm } = gridSpacing(scale);
      expect(minorMm * scale >= 10 || minorMm === 100_000).toBe(true);
    }
  });
});

describe('scaleBar', () => {
  it('em 100% mostra 1 m = 100 px', () => {
    expect(scaleBar(0.1)).toEqual({ lengthMm: 1000, widthPx: 100, label: '1 m' });
  });

  it('usa a unidade mais legível', () => {
    expect(scaleBar(2).label).toBe('5 cm');
    expect(scaleBar(20).label).toBe('5 mm');
    expect(scaleBar(0.005).label).toBe('20 m');
  });

  it('nunca ultrapassa a largura máxima', () => {
    for (const scale of [0.005, 0.0137, 0.1, 0.42, 3.3, 20]) {
      expect(scaleBar(scale).widthPx).toBeLessThanOrEqual(120);
    }
  });
});
