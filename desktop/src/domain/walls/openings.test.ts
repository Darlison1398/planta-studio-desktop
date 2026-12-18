import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import {
  elementsDuplicated,
  elementsRemoved,
  openingChanged,
  openingPlaced,
  selectionMoved,
  wallDrawn,
  wallLengthChanged,
  type Command,
} from '../commands/commands';
import {
  createEmptyDocument,
  createLayer,
  parseDocument,
  type ProjectDocument,
} from '../model/document';
import { createOpeningElement, type OpeningElement, type OpeningKind } from '../model/elements';
import { walls } from './geometry';
import { openingPlacementAt } from './openingPlacement';
import { wallOutlines } from './outline';
import { wallLayerId, type WallEndpoint } from './operations';
import { cutOutline, openingProblem, openings, openingSymbol, wallFrame } from './openings';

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

/** Parede reta de 4 m: (0,0) → (4000,0). */
const straight = () => draw(createEmptyDocument(), pt(0, 0), pt(4000, 0));
const firstWall = (doc: ProjectDocument) => walls(doc)[0] ?? raise('sem parede');
function raise(message: string): never {
  throw new Error(message);
}

function place(doc: ProjectDocument, kind: OpeningKind, offsetMm: number, wallId?: string) {
  const wall = wallId ?? firstWall(doc).id;
  return run(
    doc,
    openingPlaced(
      createOpeningElement({ layerId: firstWall(doc).layerId, wallId: wall, kind, offsetMm }),
    ),
  );
}

const round = (points: { x: number; y: number }[]) =>
  points.map((p) => [Math.round(p.x) || 0, Math.round(p.y) || 0]);

describe('portas e janelas', () => {
  it('coloca porta e janela com as medidas padrão, na camada da parede', () => {
    let doc = place(straight(), 'door', 1000);
    doc = place(doc, 'window', 2800);
    const [door, window] = openings(doc) as [OpeningElement, OpeningElement];
    expect(door).toMatchObject({ kind: 'door', widthMm: 800, heightMm: 2100, sillHeightMm: 0 });
    expect(window).toMatchObject({
      kind: 'window',
      widthMm: 1200,
      heightMm: 1200,
      sillHeightMm: 1100,
    });
    expect(door.layerId).toBe(firstWall(doc).layerId);
  });

  it('recusa abertura que não cabe ou que sobrepõe outra', () => {
    const doc = place(straight(), 'door', 1000);
    const wall = firstWall(doc);
    expect(openingProblem(doc, wall, 300, 800)).toBe('Não cabe nesta parede');
    expect(openingProblem(doc, wall, 1500, 800)).toBe('Sobrepõe outra porta ou janela');
    expect(openingProblem(doc, wall, 1800, 800)).toBeNull(); // encosta, não sobrepõe
    expect(() => place(doc, 'window', 3500)).toThrow(/Não cabe/);
  });

  it('a integridade do documento recusa aberturas soltas ou sobrepostas', () => {
    const doc = place(straight(), 'door', 1000);
    const [door] = openings(doc) as [OpeningElement];
    const loose = produce(doc, (d) => {
      (d.elements[door.id] as OpeningElement).wallId = crypto.randomUUID();
    });
    expect(parseDocument(loose).ok).toBe(false);
    const outside = produce(doc, (d) => {
      (d.elements[door.id] as OpeningElement).offsetMm = 3900;
    });
    expect(parseDocument(outside).ok).toBe(false);
  });

  it('o contorno ganha um vão em cada abertura', () => {
    const doc = place(place(straight(), 'door', 1000), 'window', 3000);
    const wall = firstWall(doc);
    const frame = wallFrame(doc, wall) ?? raise('sem referencial');
    const outline = wallOutlines(doc).get(wall.id) ?? [];
    const pieces = cutOutline(outline, frame, [
      [600, 1400],
      [2400, 3600],
    ]);
    expect(pieces).toHaveLength(3);
    const xs = pieces.map((p) => {
      const values = p.map((q) => q.x);
      return [Math.min(...values), Math.max(...values)];
    });
    expect(xs).toEqual([
      [0, 600],
      [1400, 2400],
      [3600, 4000],
    ]);
  });

  it('símbolo da porta: folha a 90° e arco até o batente oposto, no lado em que abre', () => {
    const doc = place(straight(), 'door', 1000);
    const wall = firstWall(doc);
    const frame = wallFrame(doc, wall) ?? raise('sem referencial');
    const [door] = openings(doc) as [OpeningElement];
    const [leaf, arc] = openingSymbol(frame, door);
    // Parede para +x; esquerda = +perp = (0, 1). Dobradiça no início do vão (x = 600), face y = 50.
    expect(round(leaf ?? [])).toEqual([
      [600, 50],
      [600, 850],
    ]);
    expect(round([arc?.[0] ?? { x: 0, y: 0 }, arc?.at(-1) ?? { x: 0, y: 0 }])).toEqual([
      [600, 850],
      [1400, 50],
    ]);
    const flipped = openingSymbol(frame, { ...door, hinge: 'end', swing: 'right' });
    expect(round(flipped[0] ?? [])).toEqual([
      [1400, -50],
      [1400, -850],
    ]);
  });

  it('dividir a parede (T) leva a abertura ao pedaço certo; dividir dentro do vão é recusado', () => {
    let doc = place(straight(), 'window', 3000);
    doc = draw(doc, pt(1000, 2000), {
      kind: 'wall',
      wallId: firstWall(doc).id,
      point: { x: 1000, y: 0 },
    });
    const [window] = openings(doc) as [OpeningElement];
    const host = doc.elements[window.wallId];
    expect(host?.type === 'wall' && doc.wallNodes[host.startNodeId]).toMatchObject({
      x: 1000,
      y: 0,
    });
    expect(window.offsetMm).toBe(2000);

    expect(() =>
      draw(doc, pt(3000, 2000), { kind: 'wall', wallId: window.wallId, point: { x: 3000, y: 0 } }),
    ).toThrow(/dentro de uma porta/);
  });

  it('apagar a parede apaga as aberturas dela; desfazer o T reúne e religa a abertura', () => {
    let doc = place(straight(), 'window', 3000);
    doc = draw(doc, pt(1000, 2000), {
      kind: 'wall',
      wallId: firstWall(doc).id,
      point: { x: 1000, y: 0 },
    });
    const stem = walls(doc).find((w) => doc.wallNodes[w.startNodeId]?.y === 2000) ?? raise('sem T');
    const healed = run(doc, elementsRemoved([stem.id], 'parede'));
    const [window] = openings(healed) as [OpeningElement];
    expect(walls(healed)).toHaveLength(1);
    expect(window.offsetMm).toBe(3000);

    const gone = run(healed, elementsRemoved([firstWall(healed).id], 'parede'));
    expect(openings(gone)).toHaveLength(0);
  });

  it('encurtar ou mover deixando a abertura sem caber é recusado', () => {
    const doc = place(straight(), 'window', 3000);
    const wall = firstWall(doc);
    expect(() => run(doc, wallLengthChanged(wall.id, 3000))).toThrow(/não caberia/);
    expect(() =>
      run(
        doc,
        selectionMoved({
          images: [],
          nodeIds: [wall.endNodeId],
          delta: { x: -1000, y: 0 },
          subject: 'x',
        }),
      ),
    ).toThrow(/não caberia/);
    expect(walls(run(doc, wallLengthChanged(wall.id, 5000)))).toHaveLength(1);
  });

  it('duplicar a parede copia as aberturas', () => {
    const doc = place(straight(), 'door', 1000);
    const { command } = elementsDuplicated([firstWall(doc)], { x: 0, y: 1000 }, 'parede');
    const next = run(doc, command);
    expect(openings(next)).toHaveLength(2);
    expect(new Set(openings(next).map((o) => o.wallId)).size).toBe(2);
  });
});

describe('posicionar abertura com o cursor', () => {
  const opts = { toleranceMm: 100, gridMm: 100 };

  it('acha a parede sob o cursor, encaixa na grade e define lado e dobradiça', () => {
    const doc = straight();
    const p = openingPlacementAt(doc, { x: 1234, y: 80 }, 'door', opts);
    expect(p).toMatchObject({ offsetMm: 1200, swing: 'left', hinge: 'start', problem: null });
    expect(p?.gaps).toEqual([800, 2400]);
    expect(openingPlacementAt(doc, { x: 3100, y: -60 }, 'door', opts)).toMatchObject({
      offsetMm: 3100,
      swing: 'right',
      hinge: 'end',
    });
    expect(openingPlacementAt(doc, { x: 1234, y: 400 }, 'door', opts)).toBeNull();
  });

  it('encaixa no centro da parede e nunca passa das pontas', () => {
    const doc = straight();
    expect(openingPlacementAt(doc, { x: 1950, y: 0 }, 'window', opts)).toMatchObject({
      offsetMm: 2000,
      centered: true,
    });
    expect(openingPlacementAt(doc, { x: 100, y: 0 }, 'window', opts)?.offsetMm).toBe(600);
  });

  it('aponta sobreposição e ignora paredes de camada bloqueada', () => {
    const doc = place(straight(), 'door', 1000);
    expect(openingPlacementAt(doc, { x: 1500, y: 0 }, 'door', opts)?.problem).toBe(
      'Sobrepõe outra porta ou janela',
    );
    const locked = produce(doc, (d) => {
      for (const l of d.layers) l.locked = true;
    });
    expect(openingPlacementAt(locked, { x: 3000, y: 0 }, 'door', opts)).toBeNull();
  });
});

describe('editar abertura', () => {
  const door = (doc: ProjectDocument) => openings(doc)[0] ?? raise('sem porta');

  it('muda posição, medidas e lados; recusa o que não cabe', () => {
    let doc = place(place(straight(), 'door', 1000), 'window', 3000);
    const id = door(doc).id;
    doc = run(
      doc,
      openingChanged(id, { offsetMm: 1500, widthMm: 900, swing: 'right', hinge: 'end' }, 'x'),
    );
    expect(door(doc)).toMatchObject({ offsetMm: 1500, widthMm: 900, swing: 'right', hinge: 'end' });
    expect(() => run(doc, openingChanged(id, { widthMm: 2000 }, 'x'))).toThrow(/Sobrepõe/);
    expect(() => run(doc, openingChanged(id, { offsetMm: 200 }, 'x'))).toThrow(/Não cabe/);
    expect(() => run(doc, openingChanged(id, { widthMm: 50 }, 'x'))).toThrow(/Largura mínima/);
    expect(() => run(doc, openingChanged(id, { heightMm: 2800 }, 'x'))).toThrow(/altura da parede/);
    expect(() => run(doc, openingChanged(id, { sillHeightMm: -1 }, 'x'))).toThrow(/negativo/);
  });
});

describe('modelos de porta', () => {
  const setup = () => {
    const doc = place(straight(), 'door', 1000);
    const frame = wallFrame(doc, firstWall(doc)) ?? raise('sem referencial');
    const door = openings(doc)[0] ?? raise('sem porta');
    return { doc, frame, door };
  };

  it('dupla: duas folhas de 40 cm, uma em cada batente, abrindo para o mesmo lado', () => {
    const { frame, door } = setup();
    const lines = openingSymbol(frame, { ...door, style: 'double' });
    expect(lines).toHaveLength(4);
    expect(round(lines[0] ?? [])).toEqual([
      [600, 50],
      [600, 450],
    ]);
    expect(round(lines[2] ?? [])).toEqual([
      [1400, 50],
      [1400, 450],
    ]);
  });

  it('de correr aparente: folha na face da parede, passando 5 cm do vão; seta no sentido', () => {
    const { frame, door } = setup();
    const [leaf, shaft] = openingSymbol(frame, { ...door, style: 'sliding', hinge: 'end' });
    const xs = (leaf ?? []).map((p) => Math.round(p.x));
    const ys = (leaf ?? []).map((p) => Math.round(p.y));
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([550, 1450]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([50, 90]);
    // Seta do meio do vão para a ponta final (+x).
    const [a, b] = shaft ?? [];
    expect((b?.x ?? 0) > (a?.x ?? 0)).toBe(true);
  });

  it('embutida: folha dentro da parede e o vão interno do lado para onde corre', () => {
    const { frame, door } = setup();
    const lines = openingSymbol(frame, { ...door, style: 'pocket', hinge: 'start' });
    const pocket = round(lines[1] ?? []);
    expect(pocket.map(([x]) => x)).toEqual([-200, 600]);
    const leafYs = (lines[0] ?? []).map((p) => Math.round(p.y));
    expect([Math.min(...leafYs), Math.max(...leafYs)]).toEqual([-20, 20]);
  });

  it('muda o modelo pelo comando; janela não aceita modelo; arquivo antigo continua válido', () => {
    const { doc, door } = setup();
    const next = run(doc, openingChanged(door.id, { style: 'sliding-double' }, 'Tipo da porta'));
    expect(openings(next)[0]?.style).toBe('sliding-double');
    const withWindow = place(next, 'window', 3000);
    const win = openings(withWindow).find((o) => o.kind === 'window') ?? raise('sem janela');
    expect(win.style).toBe('single');
    expect(() => run(withWindow, openingChanged(win.id, { style: 'sliding' }, 'x'))).toThrow(
      /Janela/,
    );
    expect(
      createOpeningElement({
        layerId: 'l',
        wallId: 'w',
        kind: 'window',
        offsetMm: 0,
        style: 'pocket',
      }).style,
    ).toBe('single');
  });
});
