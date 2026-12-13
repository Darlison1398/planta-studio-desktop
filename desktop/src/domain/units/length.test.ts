import { describe, expect, it } from 'vitest';
import { formatLength, fromMm, parseLength, toMm } from './length';

describe('toMm / fromMm', () => {
  it('converte metros, centímetros e milímetros', () => {
    expect(toMm(3, 'm')).toBe(3000);
    expect(toMm(0.8, 'm')).toBe(800);
    expect(toMm(80, 'cm')).toBe(800);
    expect(toMm(12.5, 'mm')).toBe(12.5);
    expect(fromMm(3500, 'm')).toBe(3.5);
    expect(fromMm(3500, 'cm')).toBe(350);
  });

  it('elimina ruído de ponto flutuante', () => {
    // 0.1 + 0.2 = 0.30000000000000004 em ponto flutuante
    expect(toMm(0.1 + 0.2, 'm')).toBe(300);
    expect(toMm(1.15, 'm')).toBe(1150);
  });
});

describe('formatLength', () => {
  it('usa metros com duas casas e vírgula decimal', () => {
    expect(formatLength(3000, 'm')).toBe('3,00 m');
    expect(formatLength(800, 'm')).toBe('0,80 m');
    expect(formatLength(1234, 'm')).toBe('1,23 m');
  });

  it('usa centímetros com até uma casa', () => {
    expect(formatLength(800, 'cm')).toBe('80 cm');
    expect(formatLength(805, 'cm')).toBe('80,5 cm');
    expect(formatLength(12000, 'cm')).toBe('1200 cm');
  });

  it('aceita número de casas explícito', () => {
    expect(formatLength(1234, 'm', 3)).toBe('1,234 m');
  });

  it('não exibe zero negativo', () => {
    expect(formatLength(-0.001, 'm')).toBe('0,00 m');
  });
});

describe('parseLength', () => {
  it.each([
    ['3', 'm', 3000],
    ['3,5', 'm', 3500],
    ['3.5', 'm', 3500],
    [',8', 'm', 800],
    ['0,80 m', 'cm', 800],
    ['350cm', 'm', 3500],
    ['  120 MM ', 'm', 120],
    ['80', 'cm', 800],
    ['-1,5', 'm', -1500],
  ] as const)('"%s" (padrão %s) → %d mm', (input, unit, expected) => {
    expect(parseLength(input, unit)).toEqual({ ok: true, value: expected });
  });

  it.each(['', 'abc', '3 metros', '1.200,50', '3,5,1', '3 m m', '--3'])('rejeita "%s"', (input) => {
    expect(parseLength(input, 'm').ok).toBe(false);
  });

  it('lê de volta o que formatLength exibe', () => {
    for (const mm of [0, 800, 3000, 3456, 12000]) {
      for (const unit of ['m', 'cm', 'mm'] as const) {
        const parsed = parseLength(formatLength(mm, unit), 'm');
        expect(parsed.ok && Math.abs(parsed.value - mm)).toBeLessThanOrEqual(5);
      }
    }
  });
});
