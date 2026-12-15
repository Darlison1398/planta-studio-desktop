import { describe, expect, it } from 'vitest';
import { extendStroke, strokesInImagePixels, type DocumentStroke } from './brush';

// Imagem de 600 × 400 px com 10 mm/px, centrada em (1000, 2000), girada 90°.
const image = {
  id: 'img',
  transform: { x: 1000, y: 2000, rotationDeg: 90 },
  widthMm: 6000,
  heightMm: 4000,
};
const size = { width: 600, height: 400 };

describe('pinceladas', () => {
  it('convertem do desenho para pixels da imagem, com o raio na escala dela', () => {
    const strokes: DocumentStroke[] = [
      { imageId: 'img', points: [{ x: 1000, y: 2000 }], radiusMm: 50 },
      // Girada 90°: andar +y no desenho é andar +x na imagem.
      { imageId: 'img', points: [{ x: 1000, y: 2100 }], radiusMm: 50 },
    ];
    const px = strokesInImagePixels(image, size, strokes);
    expect(px?.[0]?.radius).toBeCloseTo(5);
    expect(px?.[0]?.points[0]?.[0]).toBeCloseTo(300);
    expect(px?.[0]?.points[0]?.[1]).toBeCloseTo(200);
    expect(px?.[1]?.points[0]?.[0]).toBeCloseTo(310);
    expect(px?.[1]?.points[0]?.[1]).toBeCloseTo(200);
  });

  it('ignoram outras imagens e o que fica fora dela', () => {
    expect(
      strokesInImagePixels(image, size, [
        { imageId: 'outra', points: [{ x: 1000, y: 2000 }], radiusMm: 50 },
        { imageId: 'img', points: [{ x: 90_000, y: 2000 }], radiusMm: 50 },
        { imageId: 'img', points: [], radiusMm: 50 },
      ]),
    ).toBeNull();
  });

  it('traço só ganha ponto novo depois de andar um quarto do raio', () => {
    const a = extendStroke([], { x: 0, y: 0 }, 100);
    expect(extendStroke(a, { x: 10, y: 0 }, 100)).toHaveLength(1);
    expect(extendStroke(a, { x: 30, y: 0 }, 100)).toHaveLength(2);
  });
});
