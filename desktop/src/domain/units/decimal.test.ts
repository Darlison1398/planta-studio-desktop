import { describe, expect, it } from 'vitest';
import { formatDecimal, parseDecimal } from './decimal';

describe('parseDecimal', () => {
  it.each([
    ['45', 45],
    ['45,5', 45.5],
    ['45.5', 45.5],
    [',5', 0.5],
    ['-90', -90],
    [' 12 ', 12],
  ])('"%s" → %d', (input, expected) => {
    expect(parseDecimal(input)).toEqual({ ok: true, value: expected });
  });

  it.each(['', 'abc', '1,2,3', '1.200,5', '45°'])('rejeita "%s"', (input) => {
    expect(parseDecimal(input).ok).toBe(false);
  });
});

describe('formatDecimal', () => {
  it('formata em pt-BR com até N casas', () => {
    expect(formatDecimal(90)).toBe('90');
    expect(formatDecimal(45.5)).toBe('45,5');
    expect(formatDecimal(33.3333)).toBe('33,33');
    expect(formatDecimal(1234.5)).toBe('1234,5');
    expect(formatDecimal(-0.001)).toBe('0');
  });
});
