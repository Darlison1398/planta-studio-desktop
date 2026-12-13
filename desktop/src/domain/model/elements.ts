import { z } from 'zod';
import type { Mm } from '../units/length';
import {
  createId,
  idSchema,
  opacitySchema,
  positiveMmSchema,
  transformSchema,
  type Id,
  type Point,
} from './primitives';

/** Campos comuns a todo elemento gráfico. */
const elementBase = {
  id: idSchema,
  layerId: idSchema,
  name: z.string().trim().min(1).max(200).optional(),
  visible: z.boolean(),
  locked: z.boolean(),
};

/**
 * Imagem importada (PNG/JPG/WEBP) posicionada no documento.
 * O arquivo em si é um ImageAsset imutável, referenciado por `assetId`.
 * `widthMm`/`heightMm` são o tamanho exibido em medidas reais.
 */
export const imageElementSchema = z.object({
  ...elementBase,
  type: z.literal('image'),
  assetId: idSchema,
  transform: transformSchema,
  widthMm: positiveMmSchema,
  heightMm: positiveMmSchema,
  opacity: opacitySchema,
});
export type ImageElement = z.infer<typeof imageElementSchema>;

export interface NewImageElement {
  layerId: Id;
  assetId: Id;
  name: string;
  center: Point;
  widthMm: Mm;
  heightMm: Mm;
}

export function createImageElement(input: NewImageElement): ImageElement {
  return {
    id: createId(),
    type: 'image',
    layerId: input.layerId,
    assetId: input.assetId,
    name: input.name,
    transform: { x: input.center.x, y: input.center.y, rotationDeg: 0 },
    widthMm: input.widthMm,
    heightMm: input.heightMm,
    opacity: 1,
    visible: true,
    locked: false,
  };
}

/**
 * Todos os tipos de elemento, discriminados por `type`.
 * Cada novo tipo (parede, porta, móvel…) entra aqui na tarefa que o implementa.
 */
export const elementSchema = z.discriminatedUnion('type', [imageElementSchema]);
export type Element = z.infer<typeof elementSchema>;
export type ElementType = Element['type'];
