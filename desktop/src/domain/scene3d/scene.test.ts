import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import {
  furnitureChanged,
  openingPlaced,
  roomChanged,
  roomCreated,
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
  createFurnitureElement,
  createOpeningElement,
  createRoomElement,
  type OpeningKind,
} from '../model/elements';
import { CATALOG } from '../furniture/catalog';
import { furnitureBlocks, hasRecipe } from '../furniture/model3d';
import { roomLayerId } from '../rooms/operations';
import { faceAt } from '../rooms/rooms';
import { walls } from '../walls/geometry';
import { wallLayerId, type WallEndpoint } from '../walls/operations';
import { PAINT_MM } from './paint3d';
import { buildScene, prismVolume, type Prism } from './scene';

const pt = (x: number, y: number): WallEndpoint => ({ kind: 'point', point: { x, y } });

function run(doc: ProjectDocument, command: Command): ProjectDocument {
  const next = produce(doc, command.run);
  const valid = parseDocument(next);
  if (!valid.ok) throw new Error(valid.error);
  return next;
}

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

/** Parede reta de 4 m, 10 cm de espessura, 2,70 m de altura (padrão). */
const straight = () =>
  chain(createEmptyDocument(), [
    [0, 0],
    [4000, 0],
  ]);

function place(doc: ProjectDocument, kind: OpeningKind, offsetMm: number): ProjectDocument {
  const wall = walls(doc)[0];
  if (!wall) throw new Error('sem parede');
  return run(
    doc,
    openingPlaced(createOpeningElement({ layerId: wall.layerId, wallId: wall.id, kind, offsetMm })),
  );
}

/** Volume só da alvenaria (paredes, peitoris e vergas). */
const total = (prisms: readonly Prism[]) =>
  prisms.filter((p) => p.material === 'wall').reduce((s, p) => s + prismVolume(p), 0);
const of = (prisms: readonly Prism[], part: Prism['part']) => prisms.filter((p) => p.part === part);

describe('cena 3D', () => {
  it('documento vazio: cena vazia, sem caixa', () => {
    const scene = buildScene(createEmptyDocument());
    expect(scene).toEqual({ prisms: [], floors: [], bounds: null });
  });

  it('parede sem aberturas vira um prisma da altura dela', () => {
    const scene = buildScene(straight());
    expect(scene.prisms).toHaveLength(1);
    const [prism] = scene.prisms;
    expect(prism).toMatchObject({ part: 'wall', bottomMm: 0, topMm: 2700 });
    // 4 m × 10 cm × 2,70 m
    expect(total(scene.prisms)).toBeCloseTo(4000 * 100 * 2700);
    expect(scene.bounds).toEqual({ minX: 0, minY: -50, maxX: 4000, maxY: 50, maxZ: 2700 });
  });

  it('porta: dois trechos cheios e uma verga acima do vão, sem peitoril', () => {
    const scene = buildScene(place(straight(), 'door', 1000)); // 0,80 × 2,10 m
    expect(of(scene.prisms, 'wall')).toHaveLength(2);
    expect(of(scene.prisms, 'sill')).toHaveLength(0);
    const [lintel] = of(scene.prisms, 'lintel');
    expect(lintel).toMatchObject({ bottomMm: 2100, topMm: 2700 });
    // O vão tira exatamente 0,80 × 0,10 × 2,10 m da parede.
    expect(total(scene.prisms)).toBeCloseTo(4000 * 100 * 2700 - 800 * 100 * 2100);
  });

  it('janela: peitoril até 1,10 m e verga a partir de 2,30 m', () => {
    const scene = buildScene(place(straight(), 'window', 2000)); // 1,20 × 1,20, peitoril 1,10
    const [sill] = of(scene.prisms, 'sill');
    const [lintel] = of(scene.prisms, 'lintel');
    expect(sill).toMatchObject({ bottomMm: 0, topMm: 1100 });
    expect(lintel).toMatchObject({ bottomMm: 2300, topMm: 2700 });
    expect(total(scene.prisms)).toBeCloseTo(4000 * 100 * 2700 - 1200 * 100 * 1200);
  });

  it('abertura até o teto não gera verga', () => {
    let doc = place(straight(), 'door', 1000);
    doc = produce(doc, (d) => {
      for (const e of Object.values(d.elements)) if (e.type === 'opening') e.heightMm = 2700;
    });
    expect(of(buildScene(doc).prisms, 'lintel')).toHaveLength(0);
  });

  it('respeita a altura de cada parede', () => {
    const doc = produce(straight(), (d) => {
      for (const e of Object.values(d.elements)) if (e.type === 'wall') e.heightMm = 1000;
    });
    const scene = buildScene(doc);
    expect(scene.prisms[0]?.topMm).toBe(1000);
    expect(scene.bounds?.maxZ).toBe(1000);
  });

  it('elementos ou camadas ocultos não aparecem', () => {
    const hiddenWall = produce(straight(), (d) => {
      for (const e of Object.values(d.elements)) e.visible = false;
    });
    expect(buildScene(hiddenWall).prisms).toHaveLength(0);
    const hiddenLayer = produce(straight(), (d) => {
      for (const l of d.layers) l.visible = false;
    });
    expect(buildScene(hiddenLayer).prisms).toHaveLength(0);
  });

  it('cômodo fechado: quatro paredes com juntas sem sobreposição e o piso pela área útil', () => {
    let doc = chain(
      createEmptyDocument(),
      [
        [0, 0],
        [4000, 0],
        [4000, 3000],
        [0, 3000],
      ],
      true,
    );
    const cycle = faceAt(doc, { x: 2000, y: 1500 });
    if (!cycle) throw new Error('sem região');
    const layer = roomLayerId(doc) ?? createLayer('Ambientes');
    const room = createRoomElement({
      layerId: typeof layer === 'string' ? layer : layer.id,
      color: 'sand',
      boundary: { kind: 'walls', nodeIds: cycle },
    });
    doc = run(doc, roomCreated(layer, room));

    const scene = buildScene(doc);
    expect(of(scene.prisms, 'wall')).toHaveLength(4);
    // Volume do anel de paredes: (4,1 × 3,1 − 3,9 × 2,9) m² × 2,70 m — juntas sem contar em dobro.
    expect(total(scene.prisms)).toBeCloseTo((4100 * 3100 - 3900 * 2900) * 2700, -3);
    expect(scene.floors).toHaveLength(1);
    expect(scene.floors[0]?.color).toBe('sand');
    expect(scene.bounds).toMatchObject({ minX: -50, minY: -50, maxX: 4050, maxY: 3050 });
  });

  it('porta: batente em volta e folha aberta a 90° do lado em que abre', () => {
    const scene = buildScene(place(straight(), 'door', 1000)); // vão de 600 a 1400, abre à esquerda (+y)
    const frames = of(scene.prisms, 'frame');
    expect(frames).toHaveLength(3); // laterais e topo, sem base
    expect(frames.every((p) => p.material === 'frame')).toBe(true);
    const [leaf] = of(scene.prisms, 'leaf');
    expect(leaf).toMatchObject({ material: 'door', bottomMm: 0, topMm: 2100 - 30 });
    const xs = leaf?.polygon.map((p) => p.x) ?? [];
    const ys = leaf?.polygon.map((p) => p.y) ?? [];
    // Dobradiça no início do vão (encostada no batente); folha de 0,74 m saindo da face esquerda.
    expect(Math.min(...xs)).toBeCloseTo(630);
    expect(Math.max(...xs)).toBeCloseTo(665);
    expect(Math.min(...ys)).toBeCloseTo(50);
    expect(Math.max(...ys)).toBeCloseTo(50 + 740);
  });

  it('porta que abre para a direita, com dobradiça no fim: folha do outro lado', () => {
    const doc = produce(place(straight(), 'door', 1000), (d) => {
      for (const e of Object.values(d.elements))
        if (e.type === 'opening') Object.assign(e, { swing: 'right', hinge: 'end' });
    });
    const leaf = of(buildScene(doc).prisms, 'leaf')[0];
    const xs = leaf?.polygon.map((p) => p.x) ?? [];
    const ys = leaf?.polygon.map((p) => p.y) ?? [];
    expect(Math.max(...xs)).toBeCloseTo(1370);
    expect(Math.max(...ys)).toBeCloseTo(-50);
    expect(Math.min(...ys)).toBeCloseTo(-790);
  });

  it('modelos de porta no 3D: dupla, de correr aparente, embutida e de 2 folhas', () => {
    const withStyle = (style: string, hinge = 'start') =>
      produce(place(straight(), 'door', 1000), (d) => {
        for (const e of Object.values(d.elements))
          if (e.type === 'opening') Object.assign(e, { style, hinge });
      });
    const leaves = (style: string, hinge?: string) =>
      of(buildScene(withStyle(style, hinge)).prisms, 'leaf');
    const xRange = (p?: { polygon: { x: number }[] }) => {
      const xs = p?.polygon.map((q) => Math.round(q.x)) ?? [];
      return [Math.min(...xs), Math.max(...xs)];
    };
    // Dupla: duas folhas de 37 cm.
    expect(leaves('double').map((l) => xRange(l))).toEqual([
      [630, 665],
      [1335, 1370],
    ]);
    // Aparente, correndo para o fim: folha aberta depois do vão (0,74 + 2 × 5 cm) e o trilho.
    const [leaf, rail] = leaves('sliding', 'end');
    expect(xRange(leaf)).toEqual([1370, 2210]);
    expect(rail).toMatchObject({ material: 'metal', bottomMm: 2070, topMm: 2110 });
    // Embutida, correndo para o início: só 8 cm da folha ficam no vão.
    expect(xRange(leaves('pocket')[0])).toEqual([-30, 710]);
    // De 2 folhas: dois quadros (moldura) e dois vidros.
    const scene = buildScene(withStyle('sliding-double'));
    expect(of(scene.prisms, 'leaf')).toHaveLength(8);
    expect(of(scene.prisms, 'glass')).toHaveLength(2);
  });

  it('janela: batente nos quatro lados e vidro fino no meio da parede, dentro do batente', () => {
    const scene = buildScene(place(straight(), 'window', 2000));
    expect(of(scene.prisms, 'frame')).toHaveLength(4);
    expect(of(scene.prisms, 'leaf')).toHaveLength(0);
    const [glass] = of(scene.prisms, 'glass');
    expect(glass).toMatchObject({ material: 'glass', bottomMm: 1130, topMm: 2270 });
    const ys = glass?.polygon.map((p) => p.y) ?? [];
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(8);
  });

  it('abertura oculta: o vão continua, sem batente, folha nem vidro', () => {
    const doc = produce(place(straight(), 'window', 2000), (d) => {
      for (const e of Object.values(d.elements)) if (e.type === 'opening') e.visible = false;
    });
    const scene = buildScene(doc);
    expect(of(scene.prisms, 'sill')).toHaveLength(1);
    expect(of(scene.prisms, 'frame')).toHaveLength(0);
    expect(of(scene.prisms, 'glass')).toHaveLength(0);
  });

  it('móvel: blocos da receita nas medidas reais, girado e no lugar do símbolo', () => {
    const layer = createLayer('Móveis');
    const doc = produce(createEmptyDocument(), (d) => {
      d.layers.push(layer);
      const sofa = createFurnitureElement({
        layerId: layer.id,
        catalogId: 'sofa-2',
        center: { x: 1000, y: 500 },
        rotationDeg: 90,
        widthMm: 1600,
        depthMm: 850,
        tallMm: 850,
      });
      d.elements[sofa.id] = sofa;
      layer.elementIds.push(sofa.id);
    });
    const scene = buildScene(doc);
    const parts = of(scene.prisms, 'furniture');
    expect(parts).toHaveLength(furnitureBlocks('sofa-2').length);
    // Girado 90° (horário na tela): a largura de 1,60 m fica na vertical, a profundidade na horizontal.
    expect(scene.bounds).toMatchObject({
      minX: 575,
      maxX: 1425,
      minY: -300,
      maxY: 1300,
      maxZ: 850,
    });
    // Encosto (costas em y = 0) vai para x maior depois do giro: −y local → +x.
    const back = parts[0];
    const backXs = back?.polygon.map((p) => p.x) ?? [];
    expect(Math.min(...backXs)).toBeCloseTo(1425 - 0.3 * 850);
    expect(Math.max(...backXs)).toBeCloseTo(1425);
  });

  it('todo item do catálogo tem receita 3D dentro da própria caixa', () => {
    for (const item of CATALOG) {
      expect(hasRecipe(item.id), item.id).toBe(true);
      for (const b of furnitureBlocks(item.id)) {
        expect(b.x, item.id).toBeGreaterThanOrEqual(0);
        expect(b.y, item.id).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w, item.id).toBeLessThanOrEqual(1 + 1e-9);
        expect(b.y + b.h, item.id).toBeLessThanOrEqual(1 + 1e-9);
        expect(b.z1, item.id).toBeGreaterThan(b.z0);
      }
    }
  });

  describe('cores', () => {
    /** Casa 6 × 4 m com parede no meio (x = 0) e um ambiente em cada lado. */
    function twoRooms(): ProjectDocument {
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
      const wallAt = (y: number) =>
        walls(doc).find(
          (w) => doc.wallNodes[w.startNodeId]?.y === y && doc.wallNodes[w.endNodeId]?.y === y,
        )?.id ?? '';
      doc = run(
        doc,
        wallDrawn({
          layer: wallLayerId(doc) ?? '',
          from: { kind: 'wall', wallId: wallAt(-2000), point: { x: 0, y: -2000 } },
          to: { kind: 'wall', wallId: wallAt(2000), point: { x: 0, y: 2000 } },
          thicknessMm: 100,
        }).command,
      );
      for (const [x, name] of [
        [-1500, 'Sala'],
        [1500, 'Quarto'],
      ] as const) {
        const cycle = faceAt(doc, { x, y: 0 });
        if (!cycle) throw new Error('sem região');
        const layer = roomLayerId(doc) ?? createLayer('Ambientes');
        const room = createRoomElement({
          layerId: typeof layer === 'string' ? layer : layer.id,
          name,
          boundary: { kind: 'walls', nodeIds: cycle },
        });
        doc = run(doc, roomCreated(layer, room));
      }
      return doc;
    }
    const roomId = (doc: ProjectDocument, name: string) =>
      Object.values(doc.elements).find((e) => e.type === 'room' && e.name === name)?.id ?? '';
    const paint = (doc: ProjectDocument) => of(buildScene(doc).prisms, 'paint');

    it('sem cor de parede não há tinta', () => {
      expect(paint(twoRooms())).toHaveLength(0);
    });

    it('cada ambiente pinta só as faces internas dele, cobrindo o perímetro interno', () => {
      let doc = twoRooms();
      doc = run(doc, roomChanged(roomId(doc, 'Sala'), { wallColor: '#b5c4a8' }, 'Cor'));
      doc = run(doc, roomChanged(roomId(doc, 'Quarto'), { wallColor: '#4a4d52' }, 'Cor'));
      const all = paint(doc);
      const sala = all.filter((p) => p.color === '#b5c4a8');
      const quarto = all.filter((p) => p.color === '#4a4d52');
      expect(sala).toHaveLength(4);
      expect(quarto).toHaveLength(4);
      // Sala: interno de 2,90 × 3,90 m → perímetro 13,6 m, lâmina de 2 mm, 2,70 m de altura.
      const volume = sala.reduce((s, p) => s + prismVolume(p), 0);
      expect(volume).toBeCloseTo(13_600 * PAINT_MM * 2700, -5);
      // A parede do meio tem tinta dos dois lados: x ∈ [−50 − 2, −50] (sala) e [50, 50 + 2] (quarto).
      const xs = (list: Prism[]) => list.flatMap((p) => p.polygon.map((q) => q.x));
      expect(xs(sala).some((x) => Math.abs(x + 50 + PAINT_MM) < 1e-6)).toBe(true);
      expect(xs(quarto).some((x) => Math.abs(x - 50 - PAINT_MM) < 1e-6)).toBe(true);
      expect(Math.max(...xs(sala))).toBeLessThanOrEqual(-50 + 1e-6);
    });

    it('a tinta respeita os vãos: porta corta a lâmina, sobra a parte acima dela', () => {
      let doc = twoRooms();
      const bottom = walls(doc).find(
        (w) =>
          doc.wallNodes[w.startNodeId]?.y === 2000 &&
          doc.wallNodes[w.endNodeId]?.y === 2000 &&
          Math.min(doc.wallNodes[w.startNodeId]?.x ?? 0, doc.wallNodes[w.endNodeId]?.x ?? 0) < 0,
      );
      if (!bottom) throw new Error('sem parede');
      const a = doc.wallNodes[bottom.startNodeId]?.x ?? 0;
      doc = run(
        doc,
        openingPlaced(
          createOpeningElement({
            layerId: bottom.layerId,
            wallId: bottom.id,
            kind: 'door',
            offsetMm: Math.abs(-1500 - a),
          }),
        ),
      );
      doc = run(doc, roomChanged(roomId(doc, 'Sala'), { wallColor: '#b5c4a8' }, 'Cor'));
      const all = paint(doc);
      expect(all).toHaveLength(4 + 2); // a face com porta vira: antes, depois e acima do vão
      const above = all.filter((p) => p.bottomMm === 2100);
      expect(above).toHaveLength(1);
      expect(above[0]?.topMm).toBe(2700);
    });

    it('Padrão (null) remove a cor; ambiente livre não pinta', () => {
      let doc = twoRooms();
      const id = roomId(doc, 'Sala');
      doc = run(doc, roomChanged(id, { wallColor: '#b5c4a8' }, 'Cor'));
      doc = run(doc, roomChanged(id, { wallColor: null }, 'Cor'));
      expect(doc.elements[id]).not.toHaveProperty('wallColor');
      const free = produce(doc, (d) => {
        const room = d.elements[id];
        if (room?.type === 'room') {
          room.wallColor = '#b5c4a8';
          room.boundary = {
            kind: 'free',
            points: [
              { x: -2000, y: -1000 },
              { x: -1000, y: -1000 },
              { x: -1000, y: 0 },
            ],
          };
        }
      });
      expect(paint(free)).toHaveLength(0);
    });

    it('cor do móvel vai só para o material principal; null volta à receita', () => {
      const layer = createLayer('Móveis');
      const sofa = createFurnitureElement({
        layerId: layer.id,
        catalogId: 'sofa-2',
        center: { x: 0, y: 0 },
        rotationDeg: 0,
        widthMm: 1600,
        depthMm: 850,
        tallMm: 850,
      });
      let doc = produce(createEmptyDocument(), (d) => {
        d.layers.push(layer);
        d.elements[sofa.id] = sofa;
        layer.elementIds.push(sofa.id);
      });
      doc = run(doc, furnitureChanged([sofa.id], { color: '#4f6d8f' }, 'Cor do móvel'));
      const parts = of(buildScene(doc).prisms, 'furniture');
      expect(parts.filter((p) => p.material === 'fabric').every((p) => p.color === '#4f6d8f')).toBe(
        true,
      );
      expect(parts.filter((p) => p.material === 'cushion').some((p) => p.color)).toBe(false);
      doc = run(doc, furnitureChanged([sofa.id], { color: null }, 'Cor do móvel'));
      expect(doc.elements[sofa.id]).not.toHaveProperty('color');
    });

    it('o esquema aceita só #rrggbb minúsculo', () => {
      const doc = twoRooms();
      const id = roomId(doc, 'Sala');
      const withColor = (wallColor: string) =>
        parseDocument(
          produce(doc, (d) => {
            const room = d.elements[id];
            if (room?.type === 'room') room.wallColor = wallColor;
          }),
        ).ok;
      expect(withColor('#a1b2c3')).toBe(true);
      expect(withColor('#A1B2C3')).toBe(false);
      expect(withColor('#abc')).toBe(false);
    });
  });
});
