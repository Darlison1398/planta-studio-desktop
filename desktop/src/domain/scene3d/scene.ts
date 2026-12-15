import type { SceneMaterial } from '../furniture/model3d';
import type { ProjectDocument } from '../model/document';
import {
  DEFAULT_WALL_HEIGHT_MM,
  type Element,
  type OpeningElement,
  type RoomColor,
} from '../model/elements';
import type { HexColor, Id, Point } from '../model/primitives';
import { roomPolygon } from '../rooms/rooms';
import { polygonArea } from '../rooms/polygon';
import { walls } from '../walls/geometry';
import { cutOutline, framePoint, openings, openingSpan, wallFrame } from '../walls/openings';
import { wallOutlines } from '../walls/outline';
import { furniturePrisms } from './furniture3d';
import { openingPrisms } from './openings3d';
import { paintPrisms } from './paint3d';

export type { SceneMaterial };

/*
 * Cena 3D derivada do documento (docs/3d.md). TypeScript puro: só polígonos em mm e alturas;
 * quem desenha (three.js) extruda cada prisma. Nada aqui é salvo no projeto.
 */

/**
 * Parte da cena: trecho cheio de parede, peitoril (abaixo do vão), verga (acima do vão), batente
 * ou guarnição, folha de porta, vidro de janela, bloco de móvel, ou tinta (lâmina colada na face
 * interna das paredes de um ambiente com cor de parede).
 */
export type PrismPart =
  'wall' | 'sill' | 'lintel' | 'frame' | 'leaf' | 'glass' | 'furniture' | 'paint';

/** Volume vertical: polígono da planta (mm) extrudado de `bottomMm` até `topMm`. */
export interface Prism {
  /** Elemento de origem (parede, porta/janela ou móvel). */
  sourceId: Id;
  part: PrismPart;
  material: SceneMaterial;
  /** Cor escolhida pelo usuário, no lugar da cor padrão do material. */
  color?: HexColor;
  polygon: Point[];
  bottomMm: number;
  topMm: number;
}

/** Piso de um ambiente, na altura 0, e a altura do teto dele (só aparece na caminhada). */
export interface Floor {
  roomId: Id;
  color: RoomColor;
  polygon: Point[];
  /** Paredes do ambiente: a mais alta; ambiente livre: a parede mais alta da planta (ou 2,70 m). */
  ceilingMm: number;
}

export interface Bounds3D {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Altura máxima (mm). */
  maxZ: number;
}

export interface Scene3D {
  prisms: Prism[];
  floors: Floor[];
  /** Caixa de tudo o que aparece; null se a cena está vazia. */
  bounds: Bounds3D | null;
}

/** Abaixo disto (mm) um peitoril ou verga é só ruído de arredondamento. */
const MIN_PART_MM = 1;

/** O elemento aparece? Precisa estar visível e numa camada visível (como no canvas). */
function isShown(element: Element, hiddenLayers: ReadonlySet<Id>): boolean {
  return element.visible && !hiddenLayers.has(element.layerId);
}

/**
 * Monta a cena: paredes extrudadas até a altura de cada uma, com o vão de cada porta/janela
 * (peitoril embaixo, verga em cima, batente, folha ou vidro), o piso de cada ambiente e os
 * móveis.
 */
export function buildScene(doc: ProjectDocument): Scene3D {
  const hiddenLayers = new Set(doc.layers.filter((l) => !l.visible).map((l) => l.id));
  const outlines = wallOutlines(doc);
  const prisms: Prism[] = [];

  const openingsByWall = new Map<Id, OpeningElement[]>();
  for (const o of openings(doc)) {
    const list = openingsByWall.get(o.wallId) ?? [];
    list.push(o);
    openingsByWall.set(o.wallId, list);
  }

  for (const wall of walls(doc)) {
    if (!isShown(wall, hiddenLayers)) continue;
    const outline = outlines.get(wall.id);
    const frame = wallFrame(doc, wall);
    if (!outline || !frame) continue;
    const top = wall.heightMm;
    const wallOpenings = openingsByWall.get(wall.id) ?? [];
    const wallPrism = (polygon: Point[], part: PrismPart, bottomMm: number, topMm: number) =>
      prisms.push({ sourceId: wall.id, part, material: 'wall', polygon, bottomMm, topMm });

    for (const polygon of cutOutline(outline, frame, wallOpenings.map(openingSpan))) {
      wallPrism(polygon, 'wall', 0, top);
    }
    for (const o of wallOpenings) {
      const [from, to] = openingSpan(o);
      const gap = [
        framePoint(frame, from, frame.half),
        framePoint(frame, to, frame.half),
        framePoint(frame, to, -frame.half),
        framePoint(frame, from, -frame.half),
      ];
      const sillTop = Math.min(o.sillHeightMm, top);
      const headBottom = Math.min(o.sillHeightMm + o.heightMm, top);
      if (sillTop >= MIN_PART_MM) wallPrism(gap, 'sill', 0, sillTop);
      if (top - headBottom >= MIN_PART_MM) wallPrism(gap, 'lintel', headBottom, top);
      // Batente, folha e vidro: só se a própria abertura estiver visível.
      if (isShown(o, hiddenLayers)) prisms.push(...openingPrisms(frame, o, top));
    }
  }

  for (const element of Object.values(doc.elements)) {
    if (element.type === 'furniture' && isShown(element, hiddenLayers)) {
      prisms.push(...furniturePrisms(element));
    }
  }

  const floors: Floor[] = [];
  const allWalls = walls(doc);
  const tallest = allWalls.length
    ? Math.max(...allWalls.map((w) => w.heightMm))
    : DEFAULT_WALL_HEIGHT_MM;
  const wallsByPair = new Map(
    allWalls.map((w) => [[w.startNodeId, w.endNodeId].sort().join('|'), w] as const),
  );
  for (const element of Object.values(doc.elements)) {
    if (element.type !== 'room' || !isShown(element, hiddenLayers)) continue;
    const polygon = roomPolygon(doc, element);
    if (polygon.length < 3 || polygonArea(polygon) <= 0) continue;
    let ceilingMm = tallest;
    if (element.boundary.kind === 'walls') {
      const ids = element.boundary.nodeIds;
      const heights = ids
        .map((id, i) => wallsByPair.get([id, ids[(i + 1) % ids.length] ?? ''].sort().join('|')))
        .filter((w) => w !== undefined)
        .map((w) => w.heightMm);
      if (heights.length) ceilingMm = Math.max(...heights);
    }
    floors.push({ roomId: element.id, color: element.color, polygon, ceilingMm });
    prisms.push(...paintPrisms(doc, element, (wall) => isShown(wall, hiddenLayers)));
  }

  return { prisms, floors, bounds: sceneBounds(prisms, floors) };
}

function sceneBounds(prisms: readonly Prism[], floors: readonly Floor[]): Bounds3D | null {
  let b: Bounds3D | null = null;
  const include = (p: Point, z: number) => {
    if (!b) b = { minX: p.x, minY: p.y, maxX: p.x, maxY: p.y, maxZ: z };
    else {
      b.minX = Math.min(b.minX, p.x);
      b.minY = Math.min(b.minY, p.y);
      b.maxX = Math.max(b.maxX, p.x);
      b.maxY = Math.max(b.maxY, p.y);
      b.maxZ = Math.max(b.maxZ, z);
    }
  };
  for (const prism of prisms) for (const p of prism.polygon) include(p, prism.topMm);
  for (const floor of floors) for (const p of floor.polygon) include(p, 0);
  return b;
}

/** Volume do prisma (mm³). */
export function prismVolume(prism: Prism): number {
  return polygonArea(prism.polygon) * (prism.topMm - prism.bottomMm);
}
