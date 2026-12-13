import { describe, expect, it } from 'vitest';
import { formatCombo, matchesCombo, type KeyEventLike } from './keys';

function ev(partial: Partial<KeyEventLike>): KeyEventLike {
  return {
    key: '',
    code: '',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...partial,
  };
}

describe('matchesCombo', () => {
  it('exige exatamente os modificadores da combinação', () => {
    const undo = { code: 'KeyZ', ctrl: true };
    expect(matchesCombo(ev({ code: 'KeyZ', ctrlKey: true }), undo)).toBe(true);
    expect(matchesCombo(ev({ code: 'KeyZ', metaKey: true }), undo)).toBe(true);
    expect(matchesCombo(ev({ code: 'KeyZ', ctrlKey: true, shiftKey: true }), undo)).toBe(false);
    expect(matchesCombo(ev({ code: 'KeyZ' }), undo)).toBe(false);
    expect(matchesCombo(ev({ code: 'KeyZ', ctrlKey: true, altKey: true }), undo)).toBe(false);
  });

  it('símbolos casam pelo caractere, com Shift opcional quando "any"', () => {
    const help = { key: '?', shift: 'any' as const };
    expect(matchesCombo(ev({ key: '?', code: 'Slash', shiftKey: true }), help)).toBe(true);
    expect(matchesCombo(ev({ key: '?', code: 'IntlRo' }), help)).toBe(true);
    expect(matchesCombo(ev({ key: '/', code: 'Slash' }), help)).toBe(false);
  });
});

describe('formatCombo', () => {
  it('gera textos legíveis', () => {
    expect(formatCombo({ code: 'KeyZ', ctrl: true, shift: true })).toBe('Ctrl+Shift+Z');
    expect(formatCombo({ code: 'Digit1', shift: true })).toBe('Shift+1');
    expect(formatCombo({ key: 'Escape' })).toBe('Esc');
    expect(formatCombo({ key: '-', ctrl: true })).toBe('Ctrl+−');
    expect(formatCombo({ key: '?', shift: 'any' })).toBe('?');
  });
});
