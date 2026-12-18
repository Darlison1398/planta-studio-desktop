import { describe, expect, it } from 'vitest';
import { isTextInput } from './dom';

const input = (type: string) => Object.assign(document.createElement('input'), { type });

describe('isTextInput', () => {
  it('campo de texto fica com qualquer tecla', () => {
    expect(isTextInput(input('text'), 'd')).toBe(true);
    expect(isTextInput(document.createElement('textarea'), 'Delete')).toBe(true);
    expect(isTextInput(input('text'))).toBe(true);
  });

  it('rádio e caixa de marcar ficam só com setas e espaço', () => {
    expect(isTextInput(input('radio'), 'ArrowDown')).toBe(true);
    expect(isTextInput(input('checkbox'), ' ')).toBe(true);
    expect(isTextInput(input('radio'), 'd')).toBe(false);
    expect(isTextInput(input('radio'), 'Escape')).toBe(false);
  });

  it('botão e fora de elementos não são campos', () => {
    expect(isTextInput(document.createElement('button'), 'd')).toBe(false);
    expect(isTextInput(null, 'd')).toBe(false);
  });
});
