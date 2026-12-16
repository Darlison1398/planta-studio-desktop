import { describe, expect, it } from 'vitest';
import { buildRenderPrompt, imageKind, MAX_DETAILS_CHARS } from './prompt';

describe('pedido do render realista', () => {
  it('cena pelo modo da vista, regra de manter a geometria, estilo e detalhes', () => {
    const walk = buildRenderPrompt('walk', 'cozy', '  sofá verde  ');
    expect(walk).toContain('vista interna');
    expect(walk).toContain('Não acrescente nem remova paredes');
    expect(walk).toContain('Estilo: aconchegante');
    expect(walk.endsWith('Detalhes: sofá verde')).toBe(true);
    const orbit = buildRenderPrompt('orbit', 'none', '');
    expect(orbit).toContain('vista de cima');
    expect(orbit).not.toContain('Estilo:');
    expect(orbit).not.toContain('Detalhes:');
    const long = buildRenderPrompt('orbit', 'none', 'x'.repeat(5000));
    expect(long.length).toBeLessThan(orbit.length + MAX_DETAILS_CHARS + 20);
  });

  it('formato da imagem devolvida', () => {
    expect(imageKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]))).toBe('png');
    expect(imageKind(new Uint8Array([0xff, 0xd8, 0xff, 0]))).toBe('jpeg');
    const webp = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ');
    expect(imageKind(webp)).toBe('webp');
    expect(imageKind(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
