import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { wallDrawn } from '../commands/commands';
import {
  createEmptyDocument,
  createLayer,
  parseDocument,
  type ProjectDocument,
} from '../model/document';
import type { WallElement } from '../model/elements';
import { removeElements } from '../model/operations';
import type { Point } from '../model/primitives';
import { constrainAngle, walls } from './geometry';
import { wallOutlines } from './outline';
import { WallError, wallLayerId, type WallEndpoint } from './operations';
import { snapToEndpoint, snapWallPoint } from './snap';

const pt = (x: number, y: number): WallEndpoint => ({ kind: 'point', point: { x, y } });
const node = (nodeId: string): WallEndpoint => ({ kind: 'node', nodeId });

/** Desenha paredes em sequência, como a ferramenta: cada uma continua do nó anterior. */
function draw(doc: ProjectDocument, ...steps: [WallEndpoint, WallEndpoint][]): ProjectDocument {
  let current = doc;
  for (const [from, to] of steps) {
    const layer = wallLayerId(current) ?? createLayer('Paredes');
    current = produce(current, wallDrawn({ layer, from, to, thicknessMm: 100 }).command.run);
    const valid = parseDocument(current);
    if (!valid.ok) throw new Error(valid.error);
  }
  return current;
}

function nodeAt(doc: ProjectDocument, x: number, y: number): string {
  const found = Object.values(doc.wallNodes).find((n) => n.x === x && n.y === y);
  if (!found) throw new Error(`sem nó em ${String(x)},${String(y)}`);
  return found.id;
}

const round = (points: Point[] | undefined) =>
  points?.map((p) => [Math.round(p.x * 1000) / 1000 || 0, Math.round(p.y * 1000) / 1000 || 0]);

describe('esquema versão 2', () => {
  it('migra documentos da versão 1 (sem paredes)', () => {
    const v1: Record<string, unknown> = { ...createEmptyDocument(), schemaVersion: 1 };
    delete v1.wallNodes;
    const parsed = parseDocument(v1);
    expect(parsed.ok && parsed.value).toMatchObject({ schemaVersion: 3, wallNodes: {}, views: [] });
  });

  it('recusa paredes com nó inexistente, nós soltos e paredes repetidas', () => {
    const doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    const [wall] = walls(doc) as [WallElement];

    const missing = produce(doc, (d) => {
      (d.elements[wall.id] as WallElement).endNodeId = crypto.randomUUID();
    });
    expect(parseDocument(missing).ok).toBe(false);

    const orphan = produce(doc, (d) => {
      const id = crypto.randomUUID();
      d.wallNodes[id] = { id, x: 5, y: 5 };
    });
    expect(parseDocument(orphan).ok && 'aceitou').toBe(false);

    const twin = produce(doc, (d) => {
      const id = crypto.randomUUID();
      d.elements[id] = { ...wall, id };
      d.layers.at(-1)?.elementIds.push(id);
    });
    expect(parseDocument(twin).ok).toBe(false);
  });
});

describe('desenhar paredes', () => {
  it('a primeira parede cria a camada "Paredes" no topo', () => {
    const doc = draw(createEmptyDocument(), [pt(0, 0), pt(3000, 0)]);
    expect(doc.layers.map((l) => l.name)).toEqual(['Camada 1', 'Paredes']);
    expect(walls(doc)[0]).toMatchObject({ thicknessMm: 100, heightMm: 2700 });
    expect(Object.keys(doc.wallNodes)).toHaveLength(2);
  });

  it('sequência em L compartilha o nó do canto', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    doc = draw(doc, [node(nodeAt(doc, 1000, 0)), pt(1000, 1000)]);
    expect(walls(doc)).toHaveLength(2);
    expect(Object.keys(doc.wallNodes)).toHaveLength(3);
  });

  it('terminar no eixo de outra parede cria um T dividindo-a', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    const [wall] = walls(doc) as [WallElement];
    doc = draw(doc, [pt(500, 800), { kind: 'wall', wallId: wall.id, point: { x: 500, y: 3 } }]);
    expect(walls(doc)).toHaveLength(3);
    const t = nodeAt(doc, 500, 0); // projetado sobre o eixo
    expect(walls(doc).filter((w) => w.startNodeId === t || w.endNodeId === t)).toHaveLength(3);
  });

  it('parede desenhada por cima de outra é recusada (coincidiria com um pedaço dela)', () => {
    const doc = draw(createEmptyDocument(), [pt(0, 0), pt(3000, 0)]);
    const [wall] = walls(doc) as [WallElement];
    expect(() =>
      draw(doc, [
        { kind: 'wall', wallId: wall.id, point: { x: 1000, y: 0 } },
        { kind: 'wall', wallId: wall.id, point: { x: 2000, y: 0 } },
      ]),
    ).toThrow(/Já existe/);
  });

  it('cruz: parede atravessando outra, com pontas sobre ela, divide nos pontos', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(2000, 0)]);
    const [wall] = walls(doc) as [WallElement];
    doc = draw(doc, [pt(1000, -1000), { kind: 'wall', wallId: wall.id, point: { x: 1000, y: 0 } }]);
    doc = draw(doc, [node(nodeAt(doc, 1000, 0)), pt(1000, 1000)]);
    const center = nodeAt(doc, 1000, 0);
    expect(
      walls(doc).filter((w) => w.startNodeId === center || w.endNodeId === center),
    ).toHaveLength(4);
  });

  it('recusa parede curta demais, repetida ou perto da ponta (sem alterar nada)', () => {
    const doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    const [wall] = walls(doc) as [WallElement];
    const layer = wallLayerId(doc) ?? '';
    const attempt = (from: WallEndpoint, to: WallEndpoint) => () =>
      produce(doc, wallDrawn({ layer, from, to }).command.run);
    expect(attempt(pt(0, 0), pt(5, 0))).toThrow(WallError);
    expect(attempt(node(wall.startNodeId), node(wall.endNodeId))).toThrow(/Já existe/);
    expect(attempt(pt(0, 500), { kind: 'wall', wallId: wall.id, point: { x: 3, y: 0 } })).toThrow(
      /perto da ponta/,
    );
  });

  it('apagar paredes remove os nós que ficam soltos', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    doc = draw(doc, [node(nodeAt(doc, 1000, 0)), pt(1000, 1000)]);
    const second = walls(doc)[1];
    doc = produce(doc, (d) => {
      removeElements(d, [second?.id ?? '']);
    });
    expect(Object.keys(doc.wallNodes)).toHaveLength(2);
    expect(parseDocument(doc).ok).toBe(true);
  });
});

describe('contornos e junções', () => {
  it('parede solta: retângulo com pontas retas', () => {
    const doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    const [wall] = walls(doc) as [WallElement];
    expect(round(wallOutlines(doc).get(wall.id))).toEqual([
      [0, 50],
      [1000, 50],
      [1000, 0],
      [1000, -50],
      [0, -50],
      [0, 0],
    ]);
  });

  it('L: canto externo e interno em esquadria', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    doc = draw(doc, [node(nodeAt(doc, 1000, 0)), pt(1000, 1000)]);
    const [ab, bc] = walls(doc) as [WallElement, WallElement];
    expect(round(wallOutlines(doc).get(ab.id))).toEqual([
      [0, 50],
      [950, 50],
      [1000, 0],
      [1050, -50],
      [0, -50],
      [0, 0],
    ]);
    // A parede vertical compartilha os mesmos dois cantos.
    const vertical = round(wallOutlines(doc).get(bc.id));
    expect(vertical).toContainEqual([950, 50]);
    expect(vertical).toContainEqual([1050, -50]);
  });

  it('T: a parede que chega encontra a face da outra; o lado oposto segue reto', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    const [wall] = walls(doc) as [WallElement];
    doc = draw(doc, [pt(500, 800), { kind: 'wall', wallId: wall.id, point: { x: 500, y: 0 } }]);
    const outlines = wallOutlines(doc);
    const stem = walls(doc).find((w) => doc.wallNodes[w.startNodeId]?.y === 800);
    const stemOutline = round(outlines.get(stem?.id ?? ''));
    expect(stemOutline).toContainEqual([450, 50]);
    expect(stemOutline).toContainEqual([550, 50]);
    // Os dois pedaços da parede atravessada têm a face de cima contínua em y = −50.
    const tops = [...outlines.entries()]
      .filter(([id]) => id !== stem?.id)
      .flatMap(([, points]) => round(points) ?? [])
      .filter(([, y]) => y === -50)
      .map(([x]) => x)
      .sort((a, b) => (a ?? 0) - (b ?? 0));
    expect(tops).toEqual([0, 500, 500, 1000]);
  });

  it('ângulo muito agudo vira chanfro (o canto não dispara para longe)', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
    doc = draw(doc, [node(nodeAt(doc, 1000, 0)), pt(0, 20)]);
    for (const points of wallOutlines(doc).values()) {
      for (const p of points) expect(Math.abs(p.x)).toBeLessThan(1300);
    }
  });
});

describe('encaixe ao desenhar', () => {
  const doc = draw(createEmptyDocument(), [pt(0, 0), pt(1000, 0)]);
  const options = { toleranceMm: 30, gridMm: 100 };

  it('prioridade: nó → eixo de parede → grade', () => {
    expect(snapWallPoint(doc, { x: 1010, y: 15 }, options)).toMatchObject({
      kind: 'node',
      point: { x: 1000, y: 0 },
    });
    expect(snapWallPoint(doc, { x: 433, y: 20 }, options)).toMatchObject({
      kind: 'wall',
      point: { x: 433, y: 0 },
    });
    expect(snapWallPoint(doc, { x: 433, y: 260 }, options)).toEqual({
      kind: 'grid',
      point: { x: 400, y: 300 },
    });
    expect(snapWallPoint(doc, { x: 433, y: 260 }, { ...options, gridMm: null }).kind).toBe('free');
  });

  it('paredes de camadas ocultas não atraem', () => {
    const hidden = produce(doc, (d) => {
      const layer = d.layers.at(-1);
      if (layer) layer.visible = false;
    });
    expect(snapWallPoint(hidden, { x: 1010, y: 15 }, options).kind).toBe('grid');
  });

  it('vira o ponto de partida/chegada certo', () => {
    expect(snapToEndpoint({ kind: 'grid', point: { x: 1, y: 2 } })).toEqual(pt(1, 2));
  });

  it('Shift: múltiplos de 45° mantendo o comprimento projetado', () => {
    const p = constrainAngle({ x: 0, y: 0 }, { x: 1000, y: 120 });
    expect(p.x).toBeCloseTo(1000);
    expect(p.y).toBeCloseTo(0);
    const diagonal = constrainAngle({ x: 0, y: 0 }, { x: 1000, y: 900 });
    expect(diagonal.x).toBeCloseTo(diagonal.y);
  });
});
