import type { Layer, ProjectDocument } from '../model/document';
import type { RoomBoundary, RoomColor, RoomElement } from '../model/elements';
import type { HexColor, Id } from '../model/primitives';
import { WallError } from '../walls/errors';
import { furnitureLayerId } from '../furniture/operations';
import { wallLayerId } from '../walls/operations';
import { polygonArea, selfIntersects } from './polygon';
import { rooms, sameCycle } from './rooms';

/** Menor área aceita para um polígono livre (mm²): 0,01 m². */
export const MIN_ROOM_AREA_MM2 = 10_000;

/** Camada dos ambientes (a mais ao topo que tiver algum); null se ainda não há. */
export function roomLayerId(doc: ProjectDocument): Id | null {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i];
    if (layer?.elementIds.some((id) => doc.elements[id]?.type === 'room')) return layer.id;
  }
  return null;
}

/** Recusa contornos inválidos ou ambientes repetidos (mesmo ciclo de paredes). */
export function assertBoundary(doc: ProjectDocument, boundary: RoomBoundary, ignoreId?: Id) {
  if (boundary.kind === 'free') {
    if (boundary.points.length < 3)
      throw new WallError('O ambiente precisa de pelo menos 3 pontos');
    if (selfIntersects(boundary.points)) throw new WallError('O contorno se cruza');
    if (polygonArea(boundary.points) < MIN_ROOM_AREA_MM2)
      throw new WallError('Área pequena demais');
    return;
  }
  const exists = rooms(doc).some(
    (r) =>
      r.id !== ignoreId &&
      r.boundary.kind === 'walls' &&
      sameCycle(r.boundary.nodeIds, boundary.nodeIds),
  );
  if (exists) throw new WallError('Este ambiente já existe');
}

/**
 * Insere o ambiente. `layer` novo (objeto) entra logo abaixo da camada das paredes (ou no topo,
 * se ainda não há paredes): os pisos ficam por baixo das paredes.
 */
export function addRoom(doc: ProjectDocument, layer: Layer | Id, room: RoomElement): void {
  assertBoundary(doc, room.boundary);
  let target: Layer | undefined;
  if (typeof layer === 'string') {
    target = doc.layers.find((l) => l.id === layer);
  } else {
    // Abaixo das paredes e dos móveis (o piso fica por baixo de tudo).
    const above = [wallLayerId(doc), furnitureLayerId(doc)]
      .map((id) => doc.layers.findIndex((l) => l.id === id))
      .filter((i) => i >= 0);
    doc.layers.splice(above.length > 0 ? Math.min(...above) : doc.layers.length, 0, layer);
    target = doc.layers.find((l) => l.id === layer.id);
  }
  if (!target) throw new WallError('Camada inexistente');
  doc.elements[room.id] = { ...room, layerId: target.id };
  target.elementIds.push(room.id);
}

export interface RoomPatch {
  name?: string;
  color?: RoomColor;
  boundary?: RoomBoundary;
  /** Pintura das paredes no 3D; `null` volta ao padrão. */
  wallColor?: HexColor | null;
}

export function updateRoom(doc: ProjectDocument, id: Id, patch: RoomPatch): void {
  const room = doc.elements[id];
  if (room?.type !== 'room') throw new WallError('Ambiente inexistente');
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw new WallError('O nome não pode ficar vazio');
    room.name = name.slice(0, 200);
  }
  if (patch.color !== undefined) room.color = patch.color;
  if (patch.wallColor === null) delete room.wallColor;
  else if (patch.wallColor !== undefined) room.wallColor = patch.wallColor;
  if (patch.boundary !== undefined) {
    assertBoundary(doc, patch.boundary, id);
    room.boundary = patch.boundary;
  }
}
