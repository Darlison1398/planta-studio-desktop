import { z } from 'zod';
import type { Mm } from '../units/length';
import {
  createId,
  hexColorSchema,
  idSchema,
  mmSchema,
  opacitySchema,
  pointSchema,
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
  /** Escala calibrada pelo usuário (sem isso vale a provisória da importação: 1 px = 1 cm). */
  calibrated: z.boolean().optional(),
  /** Imagem importada antes de qualquer edição (remover objetos): permite voltar a ela. */
  originalAssetId: idSchema.optional(),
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

/** Padrões de porta e janela novas (docs/openings.md). */
export const OPENING_DEFAULTS = {
  door: { widthMm: 800, heightMm: 2100, sillHeightMm: 0 },
  window: { widthMm: 1200, heightMm: 1200, sillHeightMm: 1100 },
} as const;
export const MAX_OPENING_WIDTH_MM = 10_000;

/**
 * Porta ou janela: pertence a uma parede (`wallId`), na mesma camada dela. `offsetMm` é a
 * distância do nó inicial da parede até o centro da abertura, ao longo do eixo.
 * `hinge`: em que ponta da abertura fica a dobradiça (relativo à direção início→fim da parede);
 * `swing`: para que lado da parede a porta abre (esquerda = +perpendicular). Janelas ignoram os dois.
 * `style`: modelo da porta (`DOOR_STYLES`); janelas ficam sempre em 'single'. Nas portas de correr,
 * `hinge` é a ponta para onde a folha corre e `swing` a face em que corre (só na aparente).
 */
export const openingElementSchema = z.object({
  ...elementBase,
  type: z.literal('opening'),
  kind: z.enum(['door', 'window']),
  style: z.enum(['single', 'double', 'sliding', 'pocket', 'sliding-double']),
  wallId: idSchema,
  offsetMm: mmSchema.min(0),
  widthMm: positiveMmSchema.max(MAX_OPENING_WIDTH_MM),
  heightMm: positiveMmSchema.max(20_000),
  sillHeightMm: mmSchema.min(0).max(20_000),
  hinge: z.enum(['start', 'end']),
  swing: z.enum(['left', 'right']),
});
export type OpeningElement = z.infer<typeof openingElementSchema>;
export type OpeningKind = OpeningElement['kind'];
export type DoorStyle = OpeningElement['style'];

/** Modelos de porta, na ordem do painel, e o que `hinge`/`swing` significam em cada um. */
export const DOOR_STYLES: readonly {
  value: DoorStyle;
  label: string;
  /** Usa o lado da parede (`swing`). */
  side: boolean;
  /** Usa a ponta (`hinge`): dobradiça no giro, sentido em que corre nas de correr. */
  end: boolean;
}[] = [
  { value: 'single', label: 'De abrir (1 folha)', side: true, end: true },
  { value: 'double', label: 'De abrir (2 folhas)', side: true, end: false },
  { value: 'sliding', label: 'De correr aparente', side: true, end: true },
  { value: 'pocket', label: 'De correr embutida', side: false, end: true },
  { value: 'sliding-double', label: 'De correr (2 folhas)', side: false, end: false },
];

export function createOpeningElement(input: {
  id?: Id;
  layerId: Id;
  wallId: Id;
  kind: OpeningKind;
  offsetMm: Mm;
  hinge?: OpeningElement['hinge'];
  swing?: OpeningElement['swing'];
  style?: DoorStyle;
}): OpeningElement {
  const defaults = OPENING_DEFAULTS[input.kind];
  return {
    id: input.id ?? createId(),
    type: 'opening',
    kind: input.kind,
    style: input.kind === 'door' ? (input.style ?? 'single') : 'single',
    layerId: input.layerId,
    wallId: input.wallId,
    offsetMm: input.offsetMm,
    widthMm: defaults.widthMm,
    heightMm: defaults.heightMm,
    sillHeightMm: defaults.sillHeightMm,
    hinge: input.hinge ?? 'start',
    swing: input.swing ?? 'left',
    visible: true,
    locked: false,
  };
}

/** Cores de piso dos ambientes (o canvas traduz cada chave numa cor; docs/rooms.md). */
export const ROOM_COLORS = ['neutral', 'sand', 'sage', 'sky', 'rose', 'lavender'] as const;
export type RoomColor = (typeof ROOM_COLORS)[number];

/**
 * Contorno de um ambiente: ligado às paredes (sequência de nós do grafo; o contorno e a área
 * seguem as paredes) ou polígono livre (pontos em mm).
 */
export const roomBoundarySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('walls'), nodeIds: z.array(idSchema).min(3) }),
  z.object({ kind: z.literal('free'), points: z.array(pointSchema).min(3) }),
]);
export type RoomBoundary = z.infer<typeof roomBoundarySchema>;

/**
 * Ambiente (cômodo): nome, cor do piso e contorno. A área é calculada (área útil).
 * `wallColor`: pintura das faces internas das paredes na vista 3D (só ambientes ligados às
 * paredes); ausente = cor padrão. Campo opcional: projetos antigos continuam válidos.
 */
export const roomElementSchema = z.object({
  ...elementBase,
  type: z.literal('room'),
  name: z.string().trim().min(1).max(200),
  color: z.enum(ROOM_COLORS),
  boundary: roomBoundarySchema,
  wallColor: hexColorSchema.optional(),
});
export type RoomElement = z.infer<typeof roomElementSchema>;

export function createRoomElement(input: {
  id?: Id;
  layerId: Id;
  name?: string;
  color?: RoomColor;
  boundary: RoomBoundary;
}): RoomElement {
  return {
    id: input.id ?? createId(),
    type: 'room',
    layerId: input.layerId,
    name: input.name ?? 'Ambiente',
    color: input.color ?? 'neutral',
    boundary: input.boundary,
    visible: true,
    locked: false,
  };
}

/**
 * Ponta de uma cota (docs/dimensions.md). Ligada a um canto (nó), a uma face de parede (lado e
 * distância do nó inicial) ou à borda de uma porta/janela (numa face); ou um ponto fixo.
 */
export const dimensionAnchorSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('point'), point: pointSchema }),
  z.object({ kind: z.literal('node'), nodeId: idSchema }),
  z.object({
    kind: z.literal('face'),
    wallId: idSchema,
    side: z.enum(['left', 'right']),
    u: mmSchema,
  }),
  z.object({
    kind: z.literal('opening'),
    openingId: idSchema,
    edge: z.enum(['from', 'to']),
    side: z.enum(['left', 'right']),
  }),
]);
export type DimensionAnchor = z.infer<typeof dimensionAnchorSchema>;

/**
 * Cota alinhada: mede a distância entre as duas pontas; a linha fica afastada `offsetMm` na
 * perpendicular (à esquerda de início→fim quando positivo).
 */
export const dimensionElementSchema = z.object({
  ...elementBase,
  type: z.literal('dimension'),
  start: dimensionAnchorSchema,
  end: dimensionAnchorSchema,
  offsetMm: mmSchema,
});
export type DimensionElement = z.infer<typeof dimensionElementSchema>;

export function createDimensionElement(input: {
  id?: Id;
  layerId: Id;
  start: DimensionAnchor;
  end: DimensionAnchor;
  offsetMm: Mm;
}): DimensionElement {
  return {
    id: input.id ?? createId(),
    type: 'dimension',
    layerId: input.layerId,
    start: input.start,
    end: input.end,
    offsetMm: input.offsetMm,
    visible: true,
    locked: false,
  };
}

/**
 * Móvel do catálogo (docs/furniture.md). Na planta é uma caixa como a imagem: centro + rotação,
 * `widthMm` × `heightMm` (largura × profundidade, vistas de cima). `tallMm` é a altura do móvel
 * (para o 3D). `mirrored` espelha o desenho na largura. `catalogId` aponta para o catálogo
 * embutido; id desconhecido é desenhado como uma caixa.
 */
export const furnitureElementSchema = z.object({
  ...elementBase,
  type: z.literal('furniture'),
  catalogId: z.string().min(1).max(64),
  transform: transformSchema,
  widthMm: positiveMmSchema.max(20_000),
  heightMm: positiveMmSchema.max(20_000),
  tallMm: positiveMmSchema.max(20_000),
  mirrored: z.boolean(),
  /** Cor do material principal na vista 3D (docs/3d.md); ausente = cor da receita. */
  color: hexColorSchema.optional(),
});
export type FurnitureElement = z.infer<typeof furnitureElementSchema>;

export function createFurnitureElement(input: {
  id?: Id;
  layerId: Id;
  catalogId: string;
  center: Point;
  rotationDeg: number;
  widthMm: Mm;
  depthMm: Mm;
  tallMm: Mm;
}): FurnitureElement {
  return {
    id: input.id ?? createId(),
    type: 'furniture',
    layerId: input.layerId,
    catalogId: input.catalogId,
    transform: { x: input.center.x, y: input.center.y, rotationDeg: input.rotationDeg },
    widthMm: input.widthMm,
    heightMm: input.depthMm,
    tallMm: input.tallMm,
    mirrored: false,
    visible: true,
    locked: false,
  };
}

/**
 * Todos os tipos de elemento, discriminados por `type`.
 * Cada novo tipo (móvel…) entra aqui na tarefa que o implementa.
 */
export const elementSchema = z.discriminatedUnion('type', [
  imageElementSchema,
  wallElementSchema,
  openingElementSchema,
  roomElementSchema,
  dimensionElementSchema,
  furnitureElementSchema,
]);
export type Element = z.infer<typeof elementSchema>;
export type ElementType = Element['type'];

/** Elementos posicionados por centro + rotação (movidos e girados pela caixa de transformação). */
export type TransformableElement = ImageElement | FurnitureElement;

export function isTransformable(element: Element): element is TransformableElement {
  return element.type === 'image' || element.type === 'furniture';
}
