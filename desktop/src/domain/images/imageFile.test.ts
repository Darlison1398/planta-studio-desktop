import { describe, expect, it } from 'vitest';
import {
  IMAGE_LIMITS,
  detectImageMime,
  validateImageDimensions,
  validateImageFileSize,
} from './imageFile';

const bytes = (...values: number[]) => new Uint8Array(values);
const text = (s: string) => Array.from(new TextEncoder().encode(s));

describe('detectImageMime', () => {
  it('reconhece PNG, JPEG e WEBP pela assinatura', () => {
    expect(detectImageMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toBe(
      'image/png',
    );
    expect(detectImageMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(detectImageMime(bytes(...text('RIFF'), 1, 2, 3, 4, ...text('WEBP')))).toBe('image/webp');
  });

  it('rejeita outros formatos e arquivos curtos', () => {
    expect(detectImageMime(bytes(...text('GIF89a')))).toBeNull();
    expect(detectImageMime(bytes(...text('%PDF-1.7')))).toBeNull();
    expect(detectImageMime(bytes(...text('RIFF'), 1, 2, 3, 4, ...text('WAVE')))).toBeNull();
    expect(detectImageMime(bytes(0x89, 0x50))).toBeNull();
    expect(detectImageMime(bytes())).toBeNull();
  });
});

describe('validateImageFileSize', () => {
  it('aceita até o limite', () => {
    expect(validateImageFileSize(IMAGE_LIMITS.maxFileBytes).ok).toBe(true);
  });

  it('rejeita arquivo vazio ou acima do limite com mensagem clara', () => {
    expect(validateImageFileSize(0)).toEqual({ ok: false, error: 'O arquivo está vazio.' });
    const result = validateImageFileSize(IMAGE_LIMITS.maxFileBytes + 1);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain('Limite: 50,0 MB');
  });
});

describe('validateImageDimensions', () => {
  it('aceita imagens comuns', () => {
    expect(validateImageDimensions(4000, 3000)).toEqual({
      ok: true,
      value: { widthPx: 4000, heightPx: 3000 },
    });
  });

  it('rejeita lado maior que o limite', () => {
    expect(validateImageDimensions(12_001, 100).ok).toBe(false);
  });

  it('rejeita área maior que o limite mesmo com lados aceitáveis', () => {
    expect(validateImageDimensions(10_000, 6_000).ok).toBe(false);
  });

  it('rejeita dimensões nulas', () => {
    expect(validateImageDimensions(0, 100).ok).toBe(false);
  });
});
