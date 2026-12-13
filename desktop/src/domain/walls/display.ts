import type { ProjectDocument } from '../model/document';
import type { Id, Point } from '../model/primitives';
import { roomPolygon, rooms } from '../rooms/rooms';
import { walls } from './geometry';
import {
  cutOutline,
  framePoint,
  openings,
  openingSpan,
  openingSymbol,
  wallFrame,
} from './openings';
import { wallOutlines } from './outline';

export interface WallDisplay {
  /** Pedaços do contorno de cada parede (separados pelos vãos). */
  pieces: Map<Id, Point[][]>;
  /** Linhas do símbolo de cada porta/janela. */
  symbols: Map<Id, Point[][]>;
  /** Retângulo do vão de cada porta/janela (área de clique e destaque). */
  gaps: Map<Id, Point[]>;
  /** Polígono de cada ambiente (área útil, se ligado às paredes). */
  rooms: Map<Id, Point[]>;
}

/** Tudo o que o canvas precisa para desenhar paredes e aberturas, calculado de uma vez. */
export function wallDisplay(doc: ProjectDocument): WallDisplay {
  const outlines = wallOutlines(doc);
  const pieces = new Map<Id, Point[][]>();
  const symbols = new Map<Id, Point[][]>();
  const gaps = new Map<Id, Point[]>();
  const roomPolygons = new Map<Id, Point[]>();
  for (const room of rooms(doc)) roomPolygons.set(room.id, roomPolygon(doc, room));
  const spans = new Map<Id, [number, number][]>();
  for (const o of openings(doc)) {
    const list = spans.get(o.wallId) ?? [];
    list.push(openingSpan(o));
    spans.set(o.wallId, list);
  }
  for (const wall of walls(doc)) {
    const outline = outlines.get(wall.id);
    const frame = wallFrame(doc, wall);
    if (!outline || !frame) continue;
    pieces.set(wall.id, cutOutline(outline, frame, spans.get(wall.id) ?? []));
  }
  for (const o of openings(doc)) {
    const wall = doc.elements[o.wallId];
    const frame = wall?.type === 'wall' ? wallFrame(doc, wall) : null;
    if (!frame) continue;
    symbols.set(o.id, openingSymbol(frame, o));
    const [from, to] = openingSpan(o);
    gaps.set(o.id, [
      framePoint(frame, from, frame.half),
      framePoint(frame, to, frame.half),
      framePoint(frame, to, -frame.half),
      framePoint(frame, from, -frame.half),
    ]);
  }
  return { pieces, symbols, gaps, rooms: roomPolygons };
}
