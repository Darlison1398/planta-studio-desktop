import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import {
  elementsRemoved,
  roomChanged,
  roomCreated,
  selectionMoved,
  wallDrawn,
  wallNodeMoved,
  wallsChanged,
  type Command,
} from '../commands/commands';
import {
  createEmptyDocument,
  createLayer,
  parseDocument,
  type ProjectDocument,
} from '../model/document';
import { createRoomElement, type RoomElement } from '../model/elements';
import type { Point } from '../model/primitives';
import { walls } from '../walls/geometry';
import { wallLayerId, type WallEndpoint } from '../walls/operations';
import { roomLayerId } from './operations';
import { labelPoint, perimeter, polygonArea, selfIntersects } from './polygon';
import { faceAt, roomPolygon, rooms, wallFaces } from './rooms';

const pt = (x: number, y: number): WallEndpoint => ({ kind: 'point', point: { x, y } });

function run(doc: ProjectDocument, command: Command): ProjectDocument {
  const next = produce(doc, command.run);
  const valid = parseDocument(next);
  if (!valid.ok) throw new Error(valid.error);
  return next;
}

function nodeAt(doc: ProjectDocument, x: number, y: number): string {
  const found = Object.values(doc.wallNodes).find((n) => n.x === x && n.y === y);
  if (!found) throw new Error(`sem nó em ${String(x)},${String(y)}`);
  return found.id;
}

/** Desenha uma sequência fechada ou aberta de paredes (espessura 100 mm). */
function chain(doc: ProjectDocument, points: [number, number][], close = false): ProjectDocument {
  let current = doc;
  const first = points[0];
  const all = close && first ? [...points, first] : points;
  for (let i = 0; i + 1 < all.length; i++) {
    const [ax, ay] = all[i] ?? [0, 0];
    const [bx, by] = all[i + 1] ?? [0, 0];
    const existing = (x: number, y: number): WallEndpoint => {
      const node = Object.values(current.wallNodes).find((n) => n.x === x && n.y === y);
      return node ? { kind: 'node', nodeId: node.id } : pt(x, y);
    };
    const layer = wallLayerId(current) ?? createLayer('Paredes');
    current = run(
      current,
      wallDrawn({ layer, from: existing(ax, ay), to: existing(bx, by), thicknessMm: 100 }).command,
    );
  }
  return current;
}

/** Casa 6 × 4 m com parede no meio (x = 0): dois cômodos de 3 × 4 m (eixos). */
function house(): ProjectDocument {
  let doc = chain(
    createEmptyDocument(),
    [
      [-3000, -2000],
      [3000, -2000],
      [3000, 2000],
      [-3000, 2000],
    ],
    true,
  );
  const top = walls(doc).find((w) => {
    const a = doc.wallNodes[w.startNodeId];
    return a?.y === -2000 && doc.wallNodes[w.endNodeId]?.y === -2000;
  });
  const bottom = walls(doc).find((w) => {
    const a = doc.wallNodes[w.startNodeId];
    return a?.y === 2000 && doc.wallNodes[w.endNodeId]?.y === 2000;
  });
  doc = run(
    doc,
    wallDrawn({
      layer: wallLayerId(doc) ?? '',
      from: { kind: 'wall', wallId: top?.id ?? '', point: { x: 0, y: -2000 } },
      to: { kind: 'wall', wallId: bottom?.id ?? '', point: { x: 0, y: 2000 } },
      thicknessMm: 100,
    }).command,
  );
  return doc;
}

function addRoomAt(doc: ProjectDocument, point: Point, name = 'Sala'): ProjectDocument {
  const cycle = faceAt(doc, point);
  if (!cycle) throw new Error('sem região');
  const layer = roomLayerId(doc) ?? createLayer('Ambientes');
  const room = createRoomElement({
    layerId: typeof layer === 'string' ? layer : layer.id,
    name,
    boundary: { kind: 'walls', nodeIds: cycle },
  });
  return run(doc, roomCreated(layer, room));
}

const room = (doc: ProjectDocument, i = 0): RoomElement =>
  rooms(doc)[i] ??
  (() => {
    throw new Error('sem ambiente');
  })();
const areaM2 = (doc: ProjectDocument, r: RoomElement) =>
  Math.round(polygonArea(roomPolygon(doc, r)) / 10_000) / 100;

describe('polígonos', () => {
  it('área, perímetro, cruzamento e ponto do rótulo', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
      { x: 1000, y: 1000 },
      { x: 0, y: 1000 },
    ];
    expect(polygonArea(square)).toBe(1_000_000);
    expect(perimeter(square)).toBe(4000);
    expect(selfIntersects(square)).toBe(false);
    const bowtie = [square[0], square[2], square[1], square[3]] as Point[];
    expect(selfIntersects(bowtie)).toBe(true);
    // Em U, o centroide cai fora: o rótulo vai para dentro.
    const u = [
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { x: 300, y: 900 },
      { x: 700, y: 900 },
      { x: 700, y: 0 },
      { x: 1000, y: 0 },
      { x: 1000, y: 1000 },
      { x: 0, y: 1000 },
    ];
    const p = labelPoint(u);
    expect(p.y > 900 || p.x < 300 || p.x > 700).toBe(true);
  });
});

describe('ambientes', () => {
  it('acha as duas regiões fechadas; pontas soltas não contam', () => {
    let doc = house();
    doc = chain(doc, [
      [-2000, 0],
      [-1000, 0],
    ]);
    expect(wallFaces(doc)).toHaveLength(2);
    expect(faceAt(doc, { x: -1500, y: 1000 })).toHaveLength(4); // a ponta solta dentro não entra
    expect(faceAt(doc, { x: 5000, y: 0 })).toBeNull();
  });

  it('área útil pela face interna das paredes; camada abaixo das paredes', () => {
    const doc = addRoomAt(house(), { x: -1500, y: 0 });
    // Eixos 3 × 4 m; paredes de 10 cm → 2,90 × 3,90 = 11,31 m².
    expect(areaM2(doc, room(doc))).toBe(11.31);
    const roomsLayer = doc.layers.findIndex((l) => l.id === room(doc).layerId);
    const wallsLayer = doc.layers.findIndex((l) => l.id === wallLayerId(doc));
    expect(roomsLayer).toBeLessThan(wallsLayer);
    expect(() => addRoomAt(doc, { x: -1000, y: 500 })).toThrow(/já existe/);
  });

  it('acompanha as paredes: mover e engrossar mudam a área', () => {
    let doc = addRoomAt(house(), { x: -1500, y: 0 });
    doc = run(
      doc,
      selectionMoved({
        images: [],
        nodeIds: [nodeAt(doc, -3000, -2000), nodeAt(doc, -3000, 2000)],
        delta: { x: -1000, y: 0 },
        subject: 'parede',
      }),
    );
    expect(areaM2(doc, room(doc))).toBe(15.21); // 3,90 × 3,90
    doc = run(
      doc,
      wallsChanged(
        walls(doc).map((w) => w.id),
        { thicknessMm: 200 },
        'x',
      ),
    );
    expect(areaM2(doc, room(doc))).toBe(14.44); // 3,80 × 3,80
  });

  it('dividir uma parede do contorno (T de fora) mantém o ambiente ligado', () => {
    let doc = addRoomAt(house(), { x: -1500, y: 0 });
    const left = walls(doc).find(
      (w) => doc.wallNodes[w.startNodeId]?.x === -3000 && doc.wallNodes[w.endNodeId]?.x === -3000,
    );
    doc = run(
      doc,
      wallDrawn({
        layer: wallLayerId(doc) ?? '',
        from: pt(-5000, 0),
        to: { kind: 'wall', wallId: left?.id ?? '', point: { x: -3000, y: 0 } },
        thicknessMm: 100,
      }).command,
    );
    expect(room(doc).boundary.kind).toBe('walls');
    expect(areaM2(doc, room(doc))).toBe(11.31);
  });

  it('apagar uma parede do contorno: vira polígono livre com o contorno de antes', () => {
    let doc = addRoomAt(house(), { x: -1500, y: 0 });
    const middle = walls(doc).find(
      (w) => doc.wallNodes[w.startNodeId]?.x === 0 && doc.wallNodes[w.endNodeId]?.x === 0,
    );
    doc = run(doc, elementsRemoved([middle?.id ?? ''], 'parede'));
    expect(room(doc).boundary.kind).toBe('free');
    expect(room(doc).name).toBe('Sala');
    expect(areaM2(doc, room(doc))).toBe(11.31);
  });

  it('unir cantos mantém o ambiente quando o ciclo continua fechado', () => {
    let doc = chain(
      createEmptyDocument(),
      [
        [0, 0],
        [3000, 0],
        [3000, 50],
        [3000, 3000],
        [0, 3000],
      ],
      true,
    );
    doc = addRoomAt(doc, { x: 1500, y: 1500 });
    doc = run(
      doc,
      wallNodeMoved(nodeAt(doc, 3000, 50), { kind: 'node', nodeId: nodeAt(doc, 3000, 0) }),
    );
    const { boundary } = room(doc);
    expect(boundary.kind === 'walls' ? boundary.nodeIds : []).toHaveLength(4);
  });

  it('nome, cor e polígono livre inválido', () => {
    let doc = addRoomAt(house(), { x: 1500, y: 0 });
    doc = run(doc, roomChanged(room(doc).id, { name: 'Cozinha', color: 'sand' }, 'x'));
    expect(room(doc)).toMatchObject({ name: 'Cozinha', color: 'sand' });
    expect(() => run(doc, roomChanged(room(doc).id, { name: '  ' }, 'x'))).toThrow(/vazio/);
    expect(() =>
      run(
        doc,
        roomChanged(
          room(doc).id,
          {
            boundary: {
              kind: 'free',
              points: [
                { x: 0, y: 0 },
                { x: 1000, y: 1000 },
                { x: 1000, y: 0 },
                { x: 0, y: 1000 },
              ],
            },
          },
          'x',
        ),
      ),
    ).toThrow(/se cruza/);
  });
});

describe('seleção por retângulo', () => {
  it('ambiente só entra se o retângulo o envolver inteiro', async () => {
    const { selectableElementsInRect } = await import('../model/queries');
    const doc = addRoomAt(house(), { x: -1500, y: 0 });
    const roomId = room(doc).id;
    const partial = selectableElementsInRect(doc, { x: -3100, y: -2100, width: 500, height: 4200 });
    expect(partial).not.toContain(roomId);
    expect(partial.length).toBeGreaterThan(0); // paredes tocadas
    const whole = selectableElementsInRect(doc, { x: -3200, y: -2200, width: 3400, height: 4400 });
    expect(whole).toContain(roomId);
  });
});
