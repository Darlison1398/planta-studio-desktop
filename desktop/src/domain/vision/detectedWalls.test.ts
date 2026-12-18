import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { detectedWallsAccepted, imageCalibrated, wallDrawn } from '../commands/commands';
import { imageWithPixelSize } from '../images/calibration';
import {
  createEmptyDocument,
  createLayer,
  parseDocument,
  type ProjectDocument,
} from '../model/document';
import { createImageElement, type WallElement } from '../model/elements';
import { createId } from '../model/primitives';
import { walls, wallsAtNode } from '../walls/geometry';
import { wallLayerId } from '../walls/operations';
import {
  documentToImagePixel,
  imagePixelToDocument,
  looseSuggestions,
  regionInImagePixels,
  roundThickness,
  suggestionsFromSegments,
  type WallSuggestion,
} from './detectedWalls';

const image = (rotationDeg = 0) => ({
  transform: { x: 1000, y: 500, rotationDeg },
  widthMm: 6000,
  heightMm: 4000,
});
const size = { width: 600, height: 400 };

let n = 0;
const sug = (ax: number, ay: number, bx: number, by: number, t = 150): WallSuggestion => ({
  id: `s${String(n++)}`,
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
  thicknessMm: t,
});

function accept(doc: ProjectDocument, list: WallSuggestion[]): ProjectDocument {
  const layer = wallLayerId(doc) ?? createLayer('Paredes');
  const next = produce(doc, detectedWallsAccepted(layer, list).run);
  const valid = parseDocument(next);
  if (!valid.ok) throw new Error(valid.error);
  return next;
}

const degree = (doc: ProjectDocument) =>
  Object.keys(doc.wallNodes)
    .map((id) => wallsAtNode(doc, id).length)
    .sort();

describe('pixels da imagem para o desenho', () => {
  it('usa o centro, o tamanho e a rotação da imagem', () => {
    expect(imagePixelToDocument(image(), size, { x: 300, y: 200 })).toEqual({ x: 1000, y: 500 });
    expect(imagePixelToDocument(image(), size, { x: 0, y: 0 })).toEqual({ x: -2000, y: -1500 });
    // Girada 90° (horário, Y para baixo): o canto superior esquerdo vai para cima à direita.
    const p = imagePixelToDocument(image(90), size, { x: 0, y: 0 });
    expect(p).toEqual({ x: 3000, y: -2500 });
  });

  it('ida e volta com rotação; região recortada à imagem', () => {
    const img = image(30);
    for (const p of [
      { x: 0, y: 0 },
      { x: 600, y: 400 },
      { x: 123.5, y: 77 },
    ]) {
      const back = documentToImagePixel(img, size, imagePixelToDocument(img, size, p));
      expect(back.x).toBeCloseTo(p.x, 2);
      expect(back.y).toBeCloseTo(p.y, 2);
    }
    // Sem rotação: o retângulo do desenho vira o retângulo de pixels (10 mm/px).
    const plain = image();
    expect(regionInImagePixels(plain, size, { x: -1000, y: -1000 }, { x: 2000, y: 1000 })).toEqual({
      x: 100,
      y: 50,
      width: 300,
      height: 200,
    });
    // Passando da imagem: recorta; fora dela: nada.
    expect(regionInImagePixels(plain, size, { x: -9000, y: -9000 }, { x: 9000, y: 9000 })).toEqual({
      x: 0,
      y: 0,
      width: 600,
      height: 400,
    });
    expect(regionInImagePixels(plain, size, { x: 9000, y: 0 }, { x: 9500, y: 100 })).toBeNull();
  });

  it('converte segmentos: espessura em múltiplos de 5 mm, descarta curtos', () => {
    const list = suggestionsFromSegments(image(), size, [
      { x1: 0, y1: 0, x2: 600, y2: 0, thickness: 14.3 }, // 10 mm/px → 143 mm → 145
      { x1: 10, y1: 10, x2: 10.5, y2: 10, thickness: 2 }, // 5 mm: curto demais
    ]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ a: { x: -2000, y: -1500 }, b: { x: 4000, y: -1500 } });
    expect(list[0]?.thicknessMm).toBe(145);
    expect(roundThickness(143)).toBe(145);
    expect(roundThickness(3)).toBe(25);
    expect(roundThickness(5000)).toBe(1000);
  });
});

describe('aceitar paredes detectadas', () => {
  it('retângulo: cantos viram nós compartilhados, num comando só', () => {
    // Pontas detectadas com pequeno erro nos cantos.
    const doc = accept(createEmptyDocument(), [
      sug(0, 0, 4000, 0),
      sug(4003, -2, 4000, 3000),
      sug(4000, 3000, 0, 3002),
      sug(0, 3000, 1, 0),
    ]);
    expect(walls(doc)).toHaveLength(4);
    expect(Object.keys(doc.wallNodes)).toHaveLength(4);
    expect(degree(doc)).toEqual([2, 2, 2, 2]);
  });

  it('junção em T divide a parede de cima e liga a de baixo ao nó novo', () => {
    const doc = accept(createEmptyDocument(), [sug(0, 0, 4000, 0), sug(2000, 0, 2000, 3000, 100)]);
    expect(walls(doc)).toHaveLength(3);
    expect(degree(doc)).toEqual([1, 1, 1, 3]);
    const thick = walls(doc)
      .map((w: WallElement) => w.thicknessMm)
      .sort();
    expect(thick).toEqual([100, 150, 150]);
  });

  it('liga às paredes existentes e não duplica', () => {
    let doc = createEmptyDocument();
    const layer = createLayer('Paredes');
    doc = produce(
      doc,
      wallDrawn({
        layer,
        from: { kind: 'point', point: { x: 0, y: 0 } },
        to: { kind: 'point', point: { x: 4000, y: 0 } },
      }).command.run,
    );
    // Uma parede igual à existente (pulada) e uma saindo do meio dela (T na existente).
    doc = accept(doc, [sug(0, 5, 4000, -5), sug(1500, 40, 1500, 2000)]);
    expect(walls(doc)).toHaveLength(3);
    expect(doc.layers.filter((l) => l.name === 'Paredes')).toHaveLength(1);
    expect(() => accept(doc, [sug(0, 0, 4000, 0)])).toThrow(/já existem/);
  });

  it('cria a camada de paredes no mesmo comando', () => {
    const before = createEmptyDocument();
    const layer = createLayer('Paredes');
    const command = detectedWallsAccepted(layer, [sug(0, 0, 3000, 0), sug(3000, 0, 3000, 2000)]);
    expect(command.label).toBe('Aceitar 2 paredes detectadas');
    const after = produce(before, command.run);
    expect(after.layers.at(-1)?.name).toBe('Paredes');
    expect(walls(after)).toHaveLength(2);
    expect(before.layers).toHaveLength(1);
  });
});

describe('marca de imagem calibrada', () => {
  it('o comando de calibrar marca a imagem; documentos antigos (sem a marca) continuam válidos', () => {
    const doc = createEmptyDocument();
    const layerId = doc.layers[0]?.id ?? '';
    const img = createImageElement({
      layerId,
      assetId: createId(),
      name: 'planta.png',
      center: { x: 0, y: 0 },
      widthMm: 6000,
      heightMm: 4000,
    });
    const withImage = produce(doc, (d) => {
      d.elements[img.id] = img;
      d.layers[0]?.elementIds.push(img.id);
    });
    expect(parseDocument(withImage)).toMatchObject({ ok: true });
    const change = imageWithPixelSize(img, 600, 20);
    const after = produce(withImage, imageCalibrated(change, 'planta.png').run);
    const calibrated = after.elements[img.id];
    expect(calibrated?.type === 'image' && calibrated.calibrated).toBe(true);
    expect(calibrated?.type === 'image' && calibrated.widthMm).toBe(12000);
  });
});

describe('sugestões soltas', () => {
  it('soltas: não encostam em outra sugestão nem em parede existente', () => {
    const list = [
      { ...sug(0, 0, 4000, 0), id: 'cima' },
      { ...sug(4000, 0, 4000, 3000), id: 'direita' }, // canto com "cima"
      { ...sug(2000, 0, 2000, 1500), id: 'T' }, // ponta no meio de "cima"
      { ...sug(1000, 2000, 1800, 2000, 50), id: 'traço' }, // solto (móvel/texto)
      { ...sug(-3000, 5000, -3000, 6000), id: 'longe' }, // solto
      { ...sug(6000, -50, 9000, -50), id: 'na-parede' }, // sobre parede existente
    ];
    const doc = accept(createEmptyDocument(), [sug(5000, 0, 10_000, 0)]);
    expect(looseSuggestions(doc, list).sort()).toEqual(['longe', 'traço']);
  });

  it('meia espessura de folga; cruzamento conta como encostar', () => {
    const a = { ...sug(0, 0, 1000, 0, 100), id: 'a' };
    const near = { ...sug(1040, 0, 2000, 0, 100), id: 'perto' }; // 40 mm < 50 mm
    const far = { ...sug(0, 500, 1000, 500, 100), id: 'longe' };
    const crossing = { ...sug(500, 400, 500, 700, 100), id: 'cruza' };
    const doc = createEmptyDocument();
    expect(looseSuggestions(doc, [a, near])).toEqual([]);
    expect(looseSuggestions(doc, [a, far]).sort()).toEqual(['a', 'longe']);
    expect(looseSuggestions(doc, [far, crossing])).toEqual([]);
  });
});
