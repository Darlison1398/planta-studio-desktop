import type { ImageElement } from '../model/elements';
import type { GeometryChange } from '../model/operations';
import type { Point } from '../model/primitives';
import { roundMm } from '../units/length';
import { WallError } from '../walls/errors';

/*
 * Calibrar a escala de uma imagem (docs/images.md): dois pontos com medida conhecida e a
 * distância real. A imagem é escalada em torno do primeiro ponto (ele fica parado).
 */

/** Menor distância entre os pontos (mm no desenho) e limites da distância real. */
export const CALIBRATION_LIMITS = { minPickMm: 1, minRealMm: 1, maxRealMm: 1_000_000 } as const;
/** Maior lado que uma imagem calibrada pode ter (mm): 10 km. */
const MAX_SIDE_MM = 10_000_000;

function scaledAbout(image: ImageElement, pivot: Point, k: number): GeometryChange {
  if (!(k > 0) || !Number.isFinite(k)) throw new WallError('Escala inválida');
  const widthMm = roundMm(image.widthMm * k);
  const heightMm = roundMm(image.heightMm * k);
  if (Math.max(widthMm, heightMm) > MAX_SIDE_MM || Math.min(widthMm, heightMm) <= 0) {
    throw new WallError('A imagem ficaria grande ou pequena demais');
  }
  const { transform } = image;
  return {
    id: image.id,
    transform: {
      ...transform,
      x: roundMm(pivot.x + (transform.x - pivot.x) * k),
      y: roundMm(pivot.y + (transform.y - pivot.y) * k),
    },
    widthMm,
    heightMm,
  };
}

/** Nova geometria para que a distância entre `a` e `b` (no desenho) passe a ser `realMm`. */
export function calibrateImage(image: ImageElement, a: Point, b: Point, realMm: number) {
  const measured = Math.hypot(b.x - a.x, b.y - a.y);
  if (measured < CALIBRATION_LIMITS.minPickMm) throw new WallError('Os pontos coincidem');
  if (!(realMm >= CALIBRATION_LIMITS.minRealMm && realMm <= CALIBRATION_LIMITS.maxRealMm)) {
    throw new WallError('Distância fora dos limites (1 mm a 1 km)');
  }
  return scaledAbout(image, a, realMm / measured);
}

/** Nova geometria para que 1 px da imagem meça `mmPerPx` (centro parado). */
export function imageWithPixelSize(image: ImageElement, widthPx: number, mmPerPx: number) {
  if (!(mmPerPx > 0) || widthPx <= 0) throw new WallError('Escala inválida');
  const k = (mmPerPx * widthPx) / image.widthMm;
  return scaledAbout(image, { x: image.transform.x, y: image.transform.y }, k);
}
