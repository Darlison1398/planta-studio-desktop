import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { roomCreated } from '../commands/commands';
import { createEmptyDocument, createLayer, type ProjectDocument } from '../model/document';
import { createRoomElement } from '../model/elements';
import {
  autoScale,
  DEFAULT_SHEET_OPTIONS,
  fitText,
  planSheet,
  roomAreas,
  scaleBar,
  sheetDate,
  sheetFileName,
  sheetLayout,
  sheetOps,
  sheetViews,
  viewImageSize,
  viewPageOps,
  type SheetOptions,
} from './sheet';

/** Ambiente livre retangular (mm). */
function withRoom(doc: ProjectDocument, name: string, x: number, y: number, w: number, h: number) {
  const layer = doc.layers[0]?.id ?? createLayer('Ambientes');
  const room = createRoomElement({
    layerId: typeof layer === 'string' ? layer : layer.id,
    name,
    boundary: {
      kind: 'free',
      points: [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
    },
  });
  return produce(doc, roomCreated(layer, room).run);
}

const house = () =>
  withRoom(
    withRoom(createEmptyDocument(), 'Sala', 0, 0, 5000, 4000),
    'Quarto',
    5000,
    0,
    3000,
    4000,
  );
const opts = (patch: Partial<SheetOptions> = {}): SheetOptions => ({
  ...DEFAULT_SHEET_OPTIONS,
  ...patch,
});

describe('prancha', () => {
  it('diagramação: A4 deitada com coluna à direita, em pé com faixa embaixo', () => {
    const land = sheetLayout(opts());
    expect(land.page).toEqual({ width: 297, height: 210 });
    expect(land.drawing).toEqual({ x: 15, y: 15, width: 197, height: 180 });
    expect(land.stamp.x + land.stamp.width).toBe(287);
    const port = sheetLayout(opts({ paper: 'A3', orientation: 'portrait', areaTable: false }));
    expect(port.page).toEqual({ width: 297, height: 420 });
    expect(port.table).toBeNull();
    expect(port.drawing.y + port.drawing.height).toBeLessThan(port.stamp.y);
  });

  it('escala automática: a maior que cabe', () => {
    const area = { x: 0, y: 0, width: 197, height: 180 };
    expect(autoScale({ x: 0, y: 0, width: 8000, height: 4000 }, area)).toBe(50);
    expect(autoScale({ x: 0, y: 0, width: 12000, height: 4000 }, area)).toBe(75);
    expect(autoScale({ x: 0, y: 0, width: 200_000, height: 4000 }, area)).toBeNull();
  });

  it('o trecho do desenho cobre a área da planta na escala, centrado no conteúdo', () => {
    const plan = planSheet(house(), opts());
    if (!plan.ok) throw new Error('não coube');
    expect(plan.scale).toBe(50);
    expect(plan.area.width / plan.scale).toBeCloseTo(plan.layout.drawing.width);
    expect(plan.area.x + plan.area.width / 2).toBeCloseTo(4000);
    expect(plan.area.y + plan.area.height / 2).toBeCloseTo(2000);
  });

  it('não cabe na escala escolhida: sugere a automática; vazio: avisa', () => {
    const plan = planSheet(house(), opts({ scale: 20 }));
    expect(plan).toMatchObject({ ok: false, reason: 'too-big', suggestion: 50 });
    expect(planSheet(createEmptyDocument(), opts())).toMatchObject({ ok: false, reason: 'empty' });
  });

  it('carimbo e quadro de áreas com os ambientes e o total', () => {
    const doc = house();
    const rooms = roomAreas(doc);
    expect(rooms).toEqual([
      { name: 'Sala', areaMm2: 20_000_000 },
      { name: 'Quarto', areaMm2: 12_000_000 },
    ]);
    const plan = planSheet(doc, opts());
    if (!plan.ok) throw new Error('não coube');
    const ops = sheetOps(plan, opts(), {
      projectName: 'Casa',
      date: '15/12/2026',
      rooms,
      pages: 1,
    });
    const texts = ops.flatMap((o) => (o.kind === 'text' ? [o.text] : []));
    expect(texts).toEqual(
      expect.arrayContaining(['Casa', '1:50', 'A4', '15/12/2026', '20,00 m²', '12,00 m²']),
    );
    expect(texts.filter((t) => t === '32,00 m²')).toHaveLength(2); // carimbo e total do quadro
    expect(ops[0]).toMatchObject({ kind: 'image', key: 'plan', ...plan.layout.drawing });
  });

  it('quadro com ambientes demais resume o resto numa linha', () => {
    let doc = createEmptyDocument();
    for (let i = 0; i < 40; i++) doc = withRoom(doc, `Sala ${String(i)}`, i * 1000, 0, 1000, 1000);
    const plan = planSheet(doc, opts({ orientation: 'portrait' }));
    if (!plan.ok) throw new Error('não coube');
    const texts = sheetOps(plan, opts(), {
      projectName: 'x',
      date: '',
      rooms: roomAreas(doc),
      pages: 1,
    }).flatMap((o) => (o.kind === 'text' ? [o.text] : []));
    const more = texts.find((t) => t.startsWith('+ '));
    expect(more).toMatch(/^\+ \d+ ambientes$/);
    expect(texts).toContain('40,00 m²');
  });

  it('escala gráfica com passo redondo de pelo menos 8 mm', () => {
    expect(scaleBar(55, 50)).toEqual({ stepM: 0.5, segments: 5, segmentMm: 10 });
    expect(scaleBar(55, 100)).toEqual({ stepM: 1, segments: 5, segmentMm: 10 });
    expect(scaleBar(55, 200)).toEqual({ stepM: 2, segments: 5, segmentMm: 10 });
    expect(scaleBar(55, 75).segmentMm).toBeGreaterThanOrEqual(8);
  });

  it('textos, nome do arquivo e data', () => {
    expect(fitText('Sala', 50, 8)).toBe('Sala');
    expect(fitText('x'.repeat(200), 20, 8).endsWith('…')).toBe(true);
    expect(sheetFileName('Casa: nova')).toBe('Casa nova - Planta.pdf');
    expect(sheetDate(new Date(2026, 0, 5))).toBe('05/01/2026');
  });

  it('vistas 3D: entram as não excluídas, uma página cada, com nome e número', () => {
    const view = (id: string, name: string) => ({
      id,
      name,
      mode: 'orbit' as const,
      position: { x: 0, y: 0, z: 0 },
      target: { x: 1, y: 1, z: 0 },
    });
    const doc = { ...house(), views: [view('a', 'Sala'), view('b', 'Quarto')] };
    expect(sheetViews(doc, opts()).map((v) => v.name)).toEqual(['Sala', 'Quarto']);
    expect(sheetViews(doc, opts({ excludedViews: ['a'] })).map((v) => v.name)).toEqual(['Quarto']);
    // A4 deitada: moldura 277 × 190, menos a faixa de 14 mm e a folga de 5 mm, a 200 dpi.
    expect(viewImageSize(opts())).toEqual({ widthPx: 2102, heightPx: 1307 });
    const ops = viewPageOps(opts(), view('b', 'Quarto'), 3, {
      projectName: 'Casa',
      date: '15/12/2026',
      pages: 3,
    });
    expect(ops[0]).toMatchObject({ kind: 'image', key: 'b' });
    const texts = ops.flatMap((o) => (o.kind === 'text' ? [o.text] : []));
    expect(texts).toEqual([
      'Quarto',
      'Casa · Vista 3D · 15/12/2026',
      'Página 3 de 3 · Planta Studio',
    ]);
  });
});
