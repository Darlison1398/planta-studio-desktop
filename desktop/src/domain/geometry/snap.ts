import type { Point } from '../model/primitives';
import type { Mm } from '../units/length';

export function snapValue(value: Mm, step: Mm): Mm {
  return Math.round(value / step) * step;
}

/**
 * Encaixa um elemento na grade pelo canto superior esquerdo do seu retângulo envolvente
 * (como se alinha um móvel a uma parede), devolvendo o novo centro.
 */
export function snapCenterToGrid(center: Point, halfExtents: Point, gridMm: Mm): Point {
  return {
    x: snapValue(center.x - halfExtents.x, gridMm) + halfExtents.x,
    y: snapValue(center.y - halfExtents.y, gridMm) + halfExtents.y,
  };
}
