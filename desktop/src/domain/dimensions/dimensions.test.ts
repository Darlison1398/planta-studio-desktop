import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import {
  dimensionCreated,
  dimensionOffsetChanged,
  elementsRemoved,
  openingPlaced,
  selectionMoved,
  wallDrawn,
  type Command,
} from '../commands/commands';
import {
  createEmptyDocument,
  createLayer,
  parseDocument,
  type ProjectDocument,
} from '../model/document';
import {
  createDimensionElement,
  createOpeningElement,
  type DimensionAnchor,
  type DimensionElement,
} from '../model/elements';
import { walls } from '../walls/geometry';
import { wallLayerId, type WallEndpoint } from '../walls/operations';
import {
  dimensionEnds,
  dimensionGeometry,
  dimensionLayerId,
  dimensions,
  offsetThrough,
  snapDimensionPoint,
} from './dimensions';

const pt = (x: number, y: number): WallEndpoint => ({ kind: 'point', point: { x, y } });

function run(doc: ProjectDocument, command: Command): ProjectDocument {
  const next = produce(doc, command.run);
  const valid = parseDocument(next);
  if (!valid.ok) throw new Error(valid.error);
  return next;
}

function draw(doc: ProjectDocument, from: WallEndpoint, to: WallEndpoint): ProjectDocument {
  const layer = wallLayerId(doc) ?? createLayer('Paredes');
  return run(doc, wallDrawn({ layer, from, to, thicknessMm: 100 }).command);
}

function nodeAt(doc: ProjectDocument, x: number, y: number): string {
  const found = Object.values(doc.wallNodes).find((n) => n.x === x && n.y === y);
  if (!found) throw new Error(`sem nó em ${String(x)},${String(y)}`);
  return found.id;
}

function addDim(
  doc: ProjectDocument,
  start: DimensionAnchor,
  end: DimensionAnchor,
  offsetMm = 500,
) {
  const layer = dimensionLayerId(doc) ?? createLayer('Cotas');
  const dim = createDimensionElement({
    layerId: typeof layer === 'string' ? layer : layer.id,
    start,
    end,
    offsetMm,
  });
  return run(doc, dimensionCreated(layer, dim));
}

const dim = (doc: ProjectDocument): DimensionElement =>
  dimensions(doc)[0] ??
  (() => {
    throw new Error('sem cota');
  })();
const measured = (doc: ProjectDocument) => {
  const ends = dimensionEnds(doc, dim(doc));
  return ends ? Math.round(Math.hypot(ends[1].x - ends[0].x, ends[1].y - ends[0].y)) : null;
};
const opts = { toleranceMm: 100, gridMm: 100 };

/** Parede reta (0,0) → (4000,0), 10 cm. */
const straight = () => draw(createEmptyDocument(), pt(0, 0), pt(4000, 0));

describe('cotas', () => {
  it('geometria: linha afastada na perpendicular e afastamento por um ponto', () => {
    const g = dimensionGeometry({ x: 0, y: 0 }, { x: 1000, y: 0 }, 300);
    expect(g).toMatchObject({ length: 1000, lineA: { x: 0, y: 300 }, lineB: { x: 1000, y: 300 } });
    expect(offsetThrough({ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 400, y: -250 })).toBe(-250);
    expect(dimensionGeometry({ x: 0, y: 0 }, { x: 0, y: 0 }, 0)).toBeNull();
  });

  it('encaixe: canto → borda de abertura → face → grade', () => {
    let doc = straight();
    doc = run(
      doc,
      openingPlaced(
        createOpeningElement({
          layerId: walls(doc)[0]?.layerId ?? '',
          wallId: walls(doc)[0]?.id ?? '',
          kind: 'door',
          offsetMm: 2000,
        }),
      ),
    );
    expect(snapDimensionPoint(doc, { x: 30, y: 20 }, opts).kind).toBe('node');
    expect(snapDimensionPoint(doc, { x: 1610, y: 60 }, opts)).toMatchObject({
      kind: 'opening',
      point: { x: 1600, y: 50 },
    });
    expect(snapDimensionPoint(doc, { x: 1000, y: -80 }, opts)).toMatchObject({
      kind: 'face',
      point: { x: 1000, y: -50 },
    });
    expect(snapDimensionPoint(doc, { x: 1234, y: 777 }, opts)).toMatchObject({
      kind: 'point',
      point: { x: 1200, y: 800 },
    });
  });

  it('cota ligada a cantos acompanha a parede; camada "Cotas" no topo', () => {
    const base = straight();
    let doc = addDim(
      base,
      { kind: 'node', nodeId: nodeAt(base, 0, 0) },
      { kind: 'node', nodeId: nodeAt(base, 4000, 0) },
    );
    expect(measured(doc)).toBe(4000);
    expect(doc.layers.at(-1)?.name).toBe('Cotas');
    doc = run(
      doc,
      selectionMoved({
        images: [],
        nodeIds: [nodeAt(doc, 4000, 0)],
        delta: { x: 1000, y: 0 },
        subject: 'x',
      }),
    );
    expect(measured(doc)).toBe(5000);
    doc = run(doc, dimensionOffsetChanged(dim(doc).id, -800));
    expect(dim(doc).offsetMm).toBe(-800);
  });

  it('face ligada sobrevive à divisão da parede (T) e à reunião', () => {
    let doc = straight();
    doc = addDim(
      doc,
      { kind: 'face', wallId: walls(doc)[0]?.id ?? '', side: 'left', u: 3500 },
      { kind: 'point', point: { x: 3500, y: 2000 } },
    );
    doc = draw(doc, pt(1000, 2000), {
      kind: 'wall',
      wallId: walls(doc)[0]?.id ?? '',
      point: { x: 1000, y: 0 },
    });
    expect(dim(doc).start).toMatchObject({ kind: 'face', u: 2500 });
    expect(measured(doc)).toBe(1950);

    const stem = walls(doc).find((w) => doc.wallNodes[w.startNodeId]?.y === 2000);
    doc = run(doc, elementsRemoved([stem?.id ?? ''], 'parede'));
    expect(walls(doc)).toHaveLength(1);
    expect(dim(doc).start).toMatchObject({ kind: 'face', u: 3500 });
    expect(measured(doc)).toBe(1950);
  });

  it('apagar o que a cota referencia: a ponta fica fixa onde estava', () => {
    let doc = straight();
    doc = addDim(
      doc,
      { kind: 'node', nodeId: nodeAt(doc, 0, 0) },
      { kind: 'node', nodeId: nodeAt(doc, 4000, 0) },
    );
    doc = run(doc, elementsRemoved([walls(doc)[0]?.id ?? ''], 'parede'));
    expect(dim(doc).start).toEqual({ kind: 'point', point: { x: 0, y: 0 } });
    expect(measured(doc)).toBe(4000);
  });

  it('recusa pontas coincidentes', () => {
    const doc = straight();
    const node = { kind: 'node', nodeId: nodeAt(doc, 0, 0) } as const;
    expect(() => addDim(doc, node, node)).toThrow(/coincidem/);
  });
});
