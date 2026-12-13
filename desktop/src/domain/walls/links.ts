import type { ProjectDocument } from '../model/document';
import type { Id } from '../model/primitives';
import {
  dimensionAnchorPoints,
  reconcileDimensions,
  renameDimensionNode,
} from '../dimensions/dimensions';
import { linkedRoomPolygons, reconcileRooms, rooms } from '../rooms/rooms';

/*
 * O que depende do grafo de paredes (ambientes ligados, cotas ligadas). Antes de mudar o grafo,
 * `captureLinks`; depois, `restoreLinks` acerta as referências (ou solta o que se rompeu).
 */

export interface LinkSnapshot {
  rooms: ReturnType<typeof linkedRoomPolygons>;
  dimensions: ReturnType<typeof dimensionAnchorPoints>;
}

export function captureLinks(doc: ProjectDocument): LinkSnapshot {
  return { rooms: linkedRoomPolygons(doc), dimensions: dimensionAnchorPoints(doc) };
}

export function restoreLinks(doc: ProjectDocument, before: LinkSnapshot): void {
  reconcileRooms(doc, before.rooms);
  reconcileDimensions(doc, before.dimensions);
}

/** Unir cantos: quem apontava para `fromId` passa a apontar para `intoId`. */
export function renameNode(doc: ProjectDocument, fromId: Id, intoId: Id): void {
  for (const room of rooms(doc)) {
    if (room.boundary.kind === 'walls') {
      room.boundary.nodeIds = room.boundary.nodeIds.map((id) => (id === fromId ? intoId : id));
    }
  }
  renameDimensionNode(doc, fromId, intoId);
}
