import type { ImageElement } from '../model/elements';
import type { Id, Point } from '../model/primitives';
import type { BrushStroke } from '../ports/VisionService';
import { documentToImagePixel, mmPerPixel } from './detectedWalls';

/** Pincelada sobre uma imagem, em coordenadas do desenho (mm). */
export interface DocumentStroke {
  imageId: Id;
  points: Point[];
  radiusMm: number;
}

/** Limites do serviço (services/vision/planta_vision/inpaint.py e src-tauri/src/vision.rs). */
export const MAX_STROKES = 500;
export const MAX_STROKE_POINTS = 20_000;

/** Distância mínima entre pontos seguidos de um traço, em frações do raio. */
const POINT_SPACING = 0.25;

/** Acrescenta `p` ao traço se ele andou o bastante (traços com menos pontos, mesmo desenho). */
export function extendStroke(points: readonly Point[], p: Point, radiusMm: number): Point[] {
  const last = points[points.length - 1];
  if (last && Math.hypot(p.x - last.x, p.y - last.y) < radiusMm * POINT_SPACING) {
    return [...points];
  }
  return [...points, p];
}

/**
 * As pinceladas de uma imagem em pixels dela (para o serviço). Ignora as de outras imagens e as
 * que não encostam na imagem. Null se nenhuma sobra.
 */
export function strokesInImagePixels(
  image: Pick<ImageElement, 'id' | 'transform' | 'widthMm' | 'heightMm'>,
  sizePx: { width: number; height: number },
  strokes: readonly DocumentStroke[],
): BrushStroke[] | null {
  const scale = mmPerPixel(image, sizePx);
  const result: BrushStroke[] = [];
  for (const s of strokes) {
    if (s.imageId !== image.id || s.points.length === 0) continue;
    const radius = s.radiusMm / scale;
    const points = s.points.map((p) => {
      const px = documentToImagePixel(image, sizePx, p);
      return [px.x, px.y] as [number, number];
    });
    const touches = points.some(
      ([x, y]) =>
        x >= -radius && y >= -radius && x <= sizePx.width + radius && y <= sizePx.height + radius,
    );
    if (touches) result.push({ points, radius: Math.max(1, radius) });
  }
  return result.length > 0 ? result : null;
}
