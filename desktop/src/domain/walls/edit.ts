import { MIN_WALL_LENGTH_MM, type ProjectDocument } from '../model/document';
import type { WallElement } from '../model/elements';
import { createId, type Id, type Point } from '../model/primitives';
import { roundMm } from '../units/length';
import { distance, walls, wallsAtNode } from './geometry';
import { linkedRoomPolygons, reconcileRooms, rooms } from '../rooms/rooms';
import { splitWall, WallError } from './operations';
import {
  assertOpeningsFit,
  openingCenters,
  openingIdsOf,
  openingsOnWall,
  reattachOpenings,
} from './openings';

/*
 * Edição do grafo de paredes (tarefa 4.1b). Funções que mutam um rascunho (Immer) e lançam
 * WallError quando o resultado seria inválido — o comando então não muda nada.
 */

/** Limites de espessura e altura aceitos na edição (mm). */
export const WALL_LIMITS = {
  thickness: { min: 10, max: 2_000 },
  height: { min: 100, max: 20_000 },
} as const;

const COLLINEAR_EPSILON = 1e-6;

function setNode(doc: ProjectDocument, id: Id, point: Point) {
  const node = doc.wallNodes[id];
  if (!node) throw new WallError('Nó inexistente');
  node.x = roundMm(point.x);
  node.y = roundMm(point.y);
}

/** Toda parede ligada aos nós precisa continuar com o comprimento mínimo. */
function assertWallsValid(doc: ProjectDocument, nodeIds: Iterable<Id>) {
  for (const nodeId of nodeIds) {
    for (const wall of wallsAtNode(doc, nodeId)) {
      const a = doc.wallNodes[wall.startNodeId];
      const b = doc.wallNodes[wall.endNodeId];
      if (!a || !b || distance(a, b) < MIN_WALL_LENGTH_MM) {
        throw new WallError('Uma parede ligada ficaria curta demais');
      }
    }
  }
}

/** Nós usados pelas paredes indicadas. */
export function nodesOfWalls(doc: ProjectDocument, wallIds: Iterable<Id>): Set<Id> {
  const nodes = new Set<Id>();
  for (const id of wallIds) {
    const wall = doc.elements[id];
    if (wall?.type === 'wall') nodes.add(wall.startNodeId).add(wall.endNodeId);
  }
  return nodes;
}

/** Desloca nós (e com eles as paredes ligadas, que esticam). */
export function moveNodes(doc: ProjectDocument, nodeIds: Iterable<Id>, delta: Point): void {
  const ids = [...nodeIds];
  for (const id of ids) {
    const node = doc.wallNodes[id];
    if (!node) throw new WallError('Nó inexistente');
    setNode(doc, id, { x: node.x + delta.x, y: node.y + delta.y });
  }
  assertWallsValid(doc, ids);
  assertOpeningsFit(doc);
}

/**
 * Funde `fromId` em `intoId`: as paredes de um passam ao outro. A parede que ligava os dois some
 * (teria comprimento zero), e paredes que ficariam repetidas viram uma só.
 */
export function mergeNodes(doc: ProjectDocument, fromId: Id, intoId: Id): void {
  if (fromId === intoId) return;
  if (!doc.wallNodes[intoId]) throw new WallError('Nó inexistente');
  const roomsBefore = linkedRoomPolygons(doc);
  for (const room of rooms(doc)) {
    if (room.boundary.kind === 'walls') {
      room.boundary.nodeIds = room.boundary.nodeIds.map((id) => (id === fromId ? intoId : id));
    }
  }
  const removed: Id[] = [];
  const pairs = new Set<string>();
  for (const wall of walls(doc)) {
    if (wall.startNodeId === fromId) wall.startNodeId = intoId;
    if (wall.endNodeId === fromId) wall.endNodeId = intoId;
    const pair = [wall.startNodeId, wall.endNodeId].sort().join('|');
    if (wall.startNodeId === wall.endNodeId || pairs.has(pair)) removed.push(wall.id);
    else pairs.add(pair);
  }
  deleteWalls(doc, removed);
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- wallNodes é um mapa por id
  delete doc.wallNodes[fromId];
  reconcileRooms(doc, roomsBefore);
}

/** Apaga paredes e as portas/janelas delas. */
function deleteWalls(doc: ProjectDocument, ids: readonly Id[]) {
  const set = new Set([...ids, ...openingIdsOf(doc, ids)]);
  for (const layer of doc.layers) layer.elementIds = layer.elementIds.filter((id) => !set.has(id));
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- elements é um mapa por id
  for (const id of set) delete doc.elements[id];
}

/** Onde um canto arrastado foi solto. */
export type NodeDropTarget =
  | { kind: 'point'; point: Point }
  /** Sobre outro nó: os dois viram um. */
  | { kind: 'node'; nodeId: Id }
  /** Sobre o eixo de uma parede: ela é dividida ali (T). `ids`: nó e parede criados. */
  | { kind: 'wall'; wallId: Id; point: Point; ids: { node: Id; wall: Id } };

/** Move um canto de parede (as paredes ligadas esticam), ou o une a um nó/parede. */
export function moveNode(doc: ProjectDocument, nodeId: Id, target: NodeDropTarget): void {
  switch (target.kind) {
    case 'point':
      setNode(doc, nodeId, target.point);
      assertWallsValid(doc, [nodeId]);
      assertOpeningsFit(doc);
      return;
    case 'node':
      if (target.nodeId === nodeId) return;
      mergeNodes(doc, nodeId, target.nodeId);
      assertWallsValid(doc, [target.nodeId]);
      assertOpeningsFit(doc);
      return;
    case 'wall': {
      const wall = doc.elements[target.wallId];
      if (wall?.type !== 'wall') throw new WallError('Parede inexistente');
      if (wall.startNodeId === nodeId || wall.endNodeId === nodeId) {
        throw new WallError('Não dá para ligar um canto à própria parede');
      }
      splitWall(doc, wall, target.point, target.ids.node, target.ids.wall);
      mergeNodes(doc, nodeId, target.ids.node);
      assertWallsValid(doc, [target.ids.node]);
      assertOpeningsFit(doc);
      return;
    }
  }
}

/**
 * Reúne paredes divididas: se um nó ficou com exatamente duas paredes alinhadas (em sentidos
 * opostos), da mesma camada, espessura e altura, elas viram uma só e o nó some.
 */
export function healNodes(doc: ProjectDocument, nodeIds: Iterable<Id>): void {
  const roomsBefore = linkedRoomPolygons(doc);
  for (const nodeId of nodeIds) {
    const node = doc.wallNodes[nodeId];
    const pair = node ? wallsAtNode(doc, nodeId) : [];
    if (!node || pair.length !== 2) continue;
    const [w1, w2] = pair as [WallElement, WallElement];
    if (
      w1.layerId !== w2.layerId ||
      w1.thicknessMm !== w2.thicknessMm ||
      w1.heightMm !== w2.heightMm ||
      w1.locked !== w2.locked ||
      w1.visible !== w2.visible
    ) {
      continue;
    }
    const far1 = w1.startNodeId === nodeId ? w1.endNodeId : w1.startNodeId;
    const far2 = w2.startNodeId === nodeId ? w2.endNodeId : w2.startNodeId;
    const a = doc.wallNodes[far1];
    const b = doc.wallNodes[far2];
    if (!a || !b) continue;
    // Já existe parede entre as duas pontas: reunir criaria uma repetida.
    if (wallsAtNode(doc, far1).some((w) => w.startNodeId === far2 || w.endNodeId === far2))
      continue;
    const u = { x: a.x - node.x, y: a.y - node.y };
    const v = { x: b.x - node.x, y: b.y - node.y };
    const lu = Math.hypot(u.x, u.y);
    const lv = Math.hypot(v.x, v.y);
    const cross = (u.x * v.y - u.y * v.x) / (lu * lv);
    const dot = (u.x * v.x + u.y * v.y) / (lu * lv);
    if (Math.abs(cross) > COLLINEAR_EPSILON || dot > 0) continue;
    // w1 passa a ir até a ponta de w2; w2 e o nó do meio somem. Aberturas das duas vão para w1.
    const centers = openingCenters(doc, [w1.id, w2.id]);
    if (w1.startNodeId === nodeId) w1.startNodeId = far2;
    else w1.endNodeId = far2;
    for (const id of centers.keys()) {
      const o = doc.elements[id];
      if (o?.type === 'opening') o.wallId = w1.id;
    }
    deleteWalls(doc, [w2.id]);
    reattachOpenings(doc, centers, [w1.id]);
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- wallNodes é um mapa por id
    delete doc.wallNodes[nodeId];
  }
  reconcileRooms(doc, roomsBefore);
}

/** Comprimento novo: o nó final anda sobre a direção atual (as paredes ligadas acompanham). */
export function setWallLength(doc: ProjectDocument, wallId: Id, lengthMm: number): void {
  const wall = doc.elements[wallId];
  if (wall?.type !== 'wall') throw new WallError('Parede inexistente');
  if (!(lengthMm >= MIN_WALL_LENGTH_MM)) throw new WallError('Comprimento mínimo: 1 cm');
  const a = doc.wallNodes[wall.startNodeId];
  const b = doc.wallNodes[wall.endNodeId];
  if (!a || !b) throw new WallError('Parede sem nós');
  const d = distance(a, b);
  setNode(doc, b.id, {
    x: a.x + ((b.x - a.x) / d) * lengthMm,
    y: a.y + ((b.y - a.y) / d) * lengthMm,
  });
  assertWallsValid(doc, [b.id]);
  assertOpeningsFit(doc);
}

export interface WallPatch {
  thicknessMm?: number;
  heightMm?: number;
}

export function updateWalls(doc: ProjectDocument, ids: readonly Id[], patch: WallPatch): void {
  const { thickness, height } = WALL_LIMITS;
  if (
    patch.thicknessMm !== undefined &&
    !(patch.thicknessMm >= thickness.min && patch.thicknessMm <= thickness.max)
  ) {
    throw new WallError('Espessura entre 1 cm e 2 m');
  }
  if (
    patch.heightMm !== undefined &&
    !(patch.heightMm >= height.min && patch.heightMm <= height.max)
  ) {
    throw new WallError('Altura entre 10 cm e 20 m');
  }
  for (const id of ids) {
    const wall = doc.elements[id];
    if (wall?.type !== 'wall') throw new WallError('Parede inexistente');
    if (patch.thicknessMm !== undefined) wall.thicknessMm = roundMm(patch.thicknessMm);
    if (patch.heightMm !== undefined) wall.heightMm = roundMm(patch.heightMm);
  }
}

/**
 * Copia paredes deslocadas por `offset`, com nós novos. Paredes copiadas juntas continuam
 * ligadas entre si; as ligações com paredes de fora não são copiadas.
 * `copyIds[i]` é o id da cópia de `ids[i]`.
 */
export function duplicateWalls(
  doc: ProjectDocument,
  ids: readonly Id[],
  copyIds: readonly Id[],
  offset: Point,
): void {
  const nodeCopies = new Map<Id, Id>();
  const copyNode = (id: Id): Id => {
    const existing = nodeCopies.get(id);
    if (existing) return existing;
    const node = doc.wallNodes[id];
    if (!node) throw new WallError('Nó inexistente');
    const newId = createId();
    doc.wallNodes[newId] = {
      id: newId,
      x: roundMm(node.x + offset.x),
      y: roundMm(node.y + offset.y),
    };
    nodeCopies.set(id, newId);
    return newId;
  };
  ids.forEach((id, i) => {
    const wall = doc.elements[id];
    const copyId = copyIds[i];
    if (wall?.type !== 'wall' || !copyId) throw new WallError('Parede inexistente');
    const copy: WallElement = {
      ...wall,
      id: copyId,
      startNodeId: copyNode(wall.startNodeId),
      endNodeId: copyNode(wall.endNodeId),
    };
    doc.elements[copyId] = copy;
    const layer = doc.layers.find((l) => l.id === wall.layerId);
    if (!layer) throw new WallError('Camada inexistente');
    layer.elementIds.splice(layer.elementIds.indexOf(id) + 1, 0, copyId);
    // Portas e janelas vão junto com a parede.
    for (const o of openingsOnWall(doc, id)) {
      const openingCopy = { ...o, id: createId(), wallId: copyId };
      doc.elements[openingCopy.id] = openingCopy;
      layer.elementIds.splice(layer.elementIds.indexOf(copyId) + 1, 0, openingCopy.id);
    }
  });
}
