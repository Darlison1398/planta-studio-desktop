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

/** Padrões de parede nova (docs/walls.md). */
export const DEFAULT_WALL_THICKNESS_MM = 150;
export const DEFAULT_WALL_HEIGHT_MM = 2700;

/**
 * Parede: liga dois nós do grafo (`ProjectDocument.wallNodes`). A linha entre os nós é o eixo;
 * a espessura se divide metade para cada lado. O contorno é calculado (domain/walls/outline.ts).
 */
export const wallElementSchema = z.object({
  ...elementBase,
  type: z.literal('wall'),
  startNodeId: idSchema,
  endNodeId: idSchema,
  thicknessMm: positiveMmSchema.max(2_000),
  heightMm: positiveMmSchema.max(20_000),
});
export type WallElement = z.infer<typeof wallElementSchema>;

export function createWallElement(input: {
  id?: Id;
  layerId: Id;
  startNodeId: Id;
  endNodeId: Id;
  thicknessMm?: Mm;
  heightMm?: Mm;
}): WallElement {
  return {
    id: input.id ?? createId(),
    type: 'wall',
    layerId: input.layerId,
    startNodeId: input.startNodeId,
    endNodeId: input.endNodeId,
    thicknessMm: input.thicknessMm ?? DEFAULT_WALL_THICKNESS_MM,
    heightMm: input.heightMm ?? DEFAULT_WALL_HEIGHT_MM,
    visible: true,
    locked: false,
  };
}

/**
 * Todos os tipos de elemento, discriminados por `type`.
 * Cada novo tipo (porta, móvel…) entra aqui na tarefa que o implementa.
 */
export const elementSchema = z.discriminatedUnion('type', [imageElementSchema, wallElementSchema]);
export type Element = z.infer<typeof elementSchema>;
export type ElementType = Element['type'];

/** Elementos posicionados por centro + rotação (movidos e girados pela caixa de transformação). */
export type TransformableElement = ImageElement;

export function isTransformable(element: Element): element is TransformableElement {
  return element.type === 'image';
}
