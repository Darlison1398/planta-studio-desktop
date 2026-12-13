import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import {
  elementsDuplicated,
  elementsRemoved,
  selectionMoved,
  wallDrawn,
  wallLengthChanged,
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
import type { WallElement } from '../model/elements';
import { createId } from '../model/primitives';

import { walls } from './geometry';
import { wallLayerId, type WallEndpoint } from './operations';

const pt = (x: number, y: number): WallEndpoint => ({ kind: 'point', point: { x, y } });

function run(doc: ProjectDocument, command: Command): ProjectDocument {
  const next = produce(doc, command.run);
  const valid = parseDocument(next);
  if (!valid.ok) throw new Error(valid.error);
  return next;
}

function draw(doc: ProjectDocument, ...steps: [WallEndpoint, WallEndpoint][]): ProjectDocument {
  let current = doc;
  for (const [from, to] of steps) {
    const layer = wallLayerId(current) ?? createLayer('Paredes');
    current = run(current, wallDrawn({ layer, from, to }).command);
  }
  return current;
}

function nodeAt(doc: ProjectDocument, x: number, y: number): string {
  const found = Object.values(doc.wallNodes).find((n) => n.x === x && n.y === y);
  if (!found) throw new Error(`sem nó em ${String(x)},${String(y)}`);
  return found.id;
}

/** Paredes como pares de pontos, em ordem estável, para comparar. */
function segments(doc: ProjectDocument): string[] {
  return walls(doc)
    .map((w) => {
      const a = doc.wallNodes[w.startNodeId];
      const b = doc.wallNodes[w.endNodeId];
      const ends = [`${String(a?.x)},${String(a?.y)}`, `${String(b?.x)},${String(b?.y)}`].sort();
      return ends.join(' → ');
    })
    .sort();
}

const wallBetween = (doc: ProjectDocument, a: string, b: string) =>
  walls(doc).find(
    (w) => (w.startNodeId === a && w.endNodeId === b) || (w.startNodeId === b && w.endNodeId === a),
  ) as WallElement;

/** L: (0,0) → (3000,0) → (3000,2000). */
const corner = () => {
  const doc = draw(createEmptyDocument(), [pt(0, 0), pt(3000, 0)]);
  return draw(doc, [{ kind: 'node', nodeId: nodeAt(doc, 3000, 0) }, pt(3000, 2000)]);
};

describe('editar paredes', () => {
  it('mover uma parede estica as paredes ligadas', () => {
    const doc = corner();
    const wall = wallBetween(doc, nodeAt(doc, 0, 0), nodeAt(doc, 3000, 0));
    const moved = run(
      doc,
      selectionMoved({
        images: [],
        nodeIds: [wall.startNodeId, wall.endNodeId],
        delta: { x: 0, y: 500 },
        subject: 'parede',
      }),
    );
    expect(segments(moved)).toEqual(['0,500 → 3000,500', '3000,2000 → 3000,500']);
  });

  it('mover que deixaria uma parede ligada curta demais é recusado', () => {
    const doc = corner();
    const wall = wallBetween(doc, nodeAt(doc, 0, 0), nodeAt(doc, 3000, 0));
    expect(() =>
      run(
        doc,
        selectionMoved({
          images: [],
          nodeIds: [wall.startNodeId, wall.endNodeId],
          delta: { x: 0, y: 2000 },
          subject: 'parede',
        }),
      ),
    ).toThrow(/curta demais/);
  });

  it('arrastar um canto até outro nó une os dois (fecha o contorno)', () => {
    let doc = corner();
    doc = draw(doc, [{ kind: 'node', nodeId: nodeAt(doc, 3000, 2000) }, pt(100, 100)]);
    doc = run(
      doc,
      wallNodeMoved(nodeAt(doc, 100, 100), { kind: 'node', nodeId: nodeAt(doc, 0, 0) }),
    );
    expect(segments(doc)).toEqual(['0,0 → 3000,0', '0,0 → 3000,2000', '3000,0 → 3000,2000']);
    expect(Object.keys(doc.wallNodes)).toHaveLength(3);
  });

  it('unir as duas pontas de uma parede a apaga; paredes que ficariam repetidas viram uma', () => {
    let doc = corner();
    doc = run(
      doc,
      wallNodeMoved(nodeAt(doc, 3000, 2000), { kind: 'node', nodeId: nodeAt(doc, 3000, 0) }),
    );
    expect(segments(doc)).toEqual(['0,0 → 3000,0']);

    // Triângulo: unir B em C deixa A–B e A–C sobre os mesmos nós → sobra uma.
    let tri = corner();
    tri = draw(tri, [
      { kind: 'node', nodeId: nodeAt(tri, 3000, 2000) },
      { kind: 'node', nodeId: nodeAt(tri, 0, 0) },
    ]);
    tri = run(
      tri,
      wallNodeMoved(nodeAt(tri, 3000, 0), { kind: 'node', nodeId: nodeAt(tri, 3000, 2000) }),
    );
    expect(segments(tri)).toEqual(['0,0 → 3000,2000']);
  });

  it('soltar um canto sobre outra parede cria um T', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(4000, 0)]);
    doc = draw(doc, [pt(2000, 3000), pt(2000, 1000)]);
    doc = run(
      doc,
      wallNodeMoved(nodeAt(doc, 2000, 1000), {
        kind: 'wall',
        wallId: walls(doc)[0]?.id ?? '',
        point: { x: 2000, y: 0 },
        ids: { node: createId(), wall: createId() },
      }),
    );
    expect(segments(doc)).toEqual(['0,0 → 2000,0', '2000,0 → 2000,3000', '2000,0 → 4000,0']);
  });

  it('comprimento: o fim anda na direção da parede e as ligadas esticam até ele', () => {
    const doc = corner();
    const wall = wallBetween(doc, nodeAt(doc, 0, 0), nodeAt(doc, 3000, 0));
    const next = run(doc, wallLengthChanged(wall.id, 3500));
    expect(segments(next)).toEqual(['0,0 → 3500,0', '3000,2000 → 3500,0']);
    expect(() => run(doc, wallLengthChanged(wall.id, 5))).toThrow(/mínimo/);
  });

  it('espessura e altura de várias paredes; valores fora do limite são recusados', () => {
    const doc = corner();
    const ids = walls(doc).map((w) => w.id);
    const next = run(doc, wallsChanged(ids, { thicknessMm: 200, heightMm: 3000 }, 'x'));
    expect(walls(next).map((w) => [w.thicknessMm, w.heightMm])).toEqual([
      [200, 3000],
      [200, 3000],
    ]);
    expect(() => run(doc, wallsChanged(ids, { thicknessMm: 0 }, 'x'))).toThrow(/Espessura/);
    expect(() => run(doc, wallsChanged(ids, { heightMm: 50_000 }, 'x'))).toThrow(/Altura/);
  });

  it('apagar a parede de um T reúne a parede que tinha sido dividida', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(4000, 0)]);
    doc = draw(doc, [
      pt(2000, 3000),
      { kind: 'wall', wallId: walls(doc)[0]?.id ?? '', point: { x: 2000, y: 0 } },
    ]);
    expect(walls(doc)).toHaveLength(3);
    const stem = wallBetween(doc, nodeAt(doc, 2000, 3000), nodeAt(doc, 2000, 0));
    doc = run(doc, elementsRemoved([stem.id], 'parede'));
    expect(segments(doc)).toEqual(['0,0 → 4000,0']);
    expect(Object.keys(doc.wallNodes)).toHaveLength(2);
  });

  it('não reúne paredes de espessuras diferentes nem em ângulo', () => {
    let doc = draw(createEmptyDocument(), [pt(0, 0), pt(4000, 0)]);
    doc = draw(doc, [
      pt(2000, 3000),
      { kind: 'wall', wallId: walls(doc)[0]?.id ?? '', point: { x: 2000, y: 0 } },
    ]);
    const left = wallBetween(doc, nodeAt(doc, 0, 0), nodeAt(doc, 2000, 0));
    doc = run(doc, wallsChanged([left.id], { thicknessMm: 200 }, 'x'));
    const stem = wallBetween(doc, nodeAt(doc, 2000, 3000), nodeAt(doc, 2000, 0));
    doc = run(doc, elementsRemoved([stem.id], 'parede'));
    expect(walls(doc)).toHaveLength(2);

    const l = corner();
    expect(walls(run(l, elementsRemoved([], 'nada')))).toHaveLength(2);
  });

  it('duplicar copia as paredes com nós novos, ligadas entre si', () => {
    const doc = corner();
    const all = walls(doc);
    const { command, copyIds } = elementsDuplicated(all, { x: 100, y: 100 }, '2 paredes');
    const next = run(doc, command);
    expect(copyIds).toHaveLength(2);
    expect(Object.keys(next.wallNodes)).toHaveLength(6);
    expect(segments(next)).toContain('100,100 → 3100,100');
    expect(segments(next)).toContain('3100,100 → 3100,2100');
  });
});
