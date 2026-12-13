import { describe, expect, it } from 'vitest';
import { readImageFile, type ImageDecoder } from './readImageFile';

const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];

function file(bytes: number[], name = 'planta.png') {
  return new File([new Uint8Array(bytes)], name);
}

function decoderReturning(width: number, height: number): ImageDecoder {
  return () => {
    const image = new Image();
    Object.defineProperty(image, 'naturalWidth', { value: width });
    Object.defineProperty(image, 'naturalHeight', { value: height });
    return Promise.resolve(image);
  };
}

describe('readImageFile', () => {
  it('lê uma imagem válida', async () => {
    const result = await readImageFile(file(PNG_HEADER), decoderReturning(1600, 900));
    expect(result).toMatchObject({
      ok: true,
      value: { fileName: 'planta.png', mime: 'image/png', widthPx: 1600, heightPx: 900 },
    });
  });

  it('rejeita formato errado mesmo com extensão de imagem', async () => {
    const pdf = Array.from(new TextEncoder().encode('%PDF-1.7 xxxx'));
    const result = await readImageFile(file(pdf, 'falso.png'), decoderReturning(10, 10));
    expect(result).toEqual({ ok: false, error: 'Formato não suportado. Use PNG, JPG ou WEBP.' });
  });

  it('rejeita arquivo vazio', async () => {
    expect((await readImageFile(file([]), decoderReturning(1, 1))).ok).toBe(false);
  });

  it('informa arquivo corrompido quando a decodificação falha', async () => {
    const failing: ImageDecoder = () => Promise.reject(new Error('decode'));
    const result = await readImageFile(file(PNG_HEADER), failing);
    expect(!result.ok && result.error).toMatch(/corrompido/);
  });

  it('rejeita imagem com dimensões acima do limite', async () => {
    const result = await readImageFile(file(PNG_HEADER), decoderReturning(20_000, 100));
    expect(!result.ok && result.error).toMatch(/Limite: 12000 px/);
  });
});
