import { describe, expect, it } from 'vitest';
import { createImageElement, type ImageElement } from '../model/elements';
import { calibrateImage, imageWithPixelSize } from './calibration';

/** Imagem 600 × 400 px na escala provisória (1 px = 1 cm): 6 × 4 m, centro em (0, 0). */
function image(): ImageElement {
  return {
    ...createImageElement({
      layerId: 'l',
      assetId: 'a',
      name: 'planta.png',
      center: { x: 0, y: 0 },
      widthMm: 6000,
      heightMm: 4000,
    }),
    transform: { x: 0, y: 0, rotationDeg: 0 },
  };
}

describe('calibrar escala', () => {
  it('escala em torno do 1º ponto: a medida passa a ser a distância real', () => {
    // Pontos a 2 m um do outro no desenho, que na realidade medem 5 m: fator 2,5.
    const change = calibrateImage(image(), { x: -3000, y: -2000 }, { x: -1000, y: -2000 }, 5000);
    expect(change).toMatchObject({
      widthMm: 15000,
      heightMm: 10000,
      transform: { x: 4500, y: 3000, rotationDeg: 0 },
    });
  });

  it('recusa pontos coincidentes e distâncias fora dos limites', () => {
    const p = { x: 0, y: 0 };
    expect(() => calibrateImage(image(), p, p, 1000)).toThrow(/coincidem/);
    expect(() => calibrateImage(image(), p, { x: 100, y: 0 }, 0)).toThrow(/limites/);
    expect(() => calibrateImage(image(), p, { x: 1, y: 0 }, 1_000_000)).toThrow(/grande/);
  });

  it('tamanho de 1 px digitado: centro parado', () => {
    expect(imageWithPixelSize(image(), 600, 25)).toMatchObject({
      widthMm: 15000,
      heightMm: 10000,
      transform: { x: 0, y: 0 },
    });
  });
});
