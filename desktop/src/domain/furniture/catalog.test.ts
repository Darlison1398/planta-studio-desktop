import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { furniturePlaced, roomCreated, wallDrawn } from '../commands/commands';
import { createEmptyDocument, createLayer, parseDocument } from '../model/document';
import { createFurnitureElement, createRoomElement } from '../model/elements';
import { CATALOG, catalogItem, CATEGORIES, searchCatalog } from './catalog';
import { DINING_SETS } from './dining';
import { furnitureBlocks, mainMaterial } from './model3d';
import { addFurniture, furnitureLayerId } from './operations';
import { placeShape } from './symbol';

describe('catálogo de móveis', () => {
  it('ids únicos, todas as categorias têm itens, formas dentro da caixa', () => {
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length);
    for (const c of CATEGORIES) expect(CATALOG.some((i) => i.category === c)).toBe(true);
    for (const item of CATALOG) {
      expect(item.widthMm).toBeGreaterThan(0);
      for (const s of item.shapes) {
        const xs =
          s.t === 'rect'
            ? [s.x, s.x + s.w]
            : s.t === 'ellipse'
              ? [s.cx - s.rx, s.cx + s.rx]
              : s.pts.filter((_, i) => i % 2 === 0);
        const ys =
          s.t === 'rect'
            ? [s.y, s.y + s.h]
            : s.t === 'ellipse'
              ? [s.cy - s.ry, s.cy + s.ry]
              : s.pts.filter((_, i) => i % 2 === 1);
        for (const v of [...xs, ...ys]) expect(v, item.id).toBeGreaterThanOrEqual(-1e-9);
        for (const v of [...xs, ...ys]) expect(v, item.id).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
    expect(catalogItem('cama-casal')).toMatchObject({ widthMm: 1380, depthMm: 1880 });
  });

  it('busca sem acento e por palavra-chave', () => {
    expect(searchCatalog('sofa').map((i) => i.id)).toEqual([
      'sofa-2',
      'sofa-3',
      'sofa-canto',
      'sofa-chaise',
    ]);
    expect(searchCatalog('GELADEIRA').map((i) => i.id)).toEqual(['geladeira', 'geladeira-duplex']);
    expect(searchCatalog('cooktop').map((i) => i.id)).toEqual(['fogao-4', 'bancada-cooktop']);
    expect(searchCatalog('privada').map((i) => i.id)).toEqual(['vaso']);
    expect(searchCatalog('  ')).toHaveLength(CATALOG.length);
  });

  it('conjuntos de jantar: medidas, cadeiras dentro da caixa e fora do tampo', () => {
    expect(catalogItem('mesa-6')).toMatchObject({
      category: 'Sala de jantar',
      widthMm: 1800,
      depthMm: 1600,
    });
    expect(catalogItem('mesa-8')).toMatchObject({ widthMm: 2900, depthMm: 1700 });
    expect(catalogItem('mesa-4')?.category).toBe('Sala de jantar');
    const counts = {
      'mesa-2': 2,
      'mesa-6': 6,
      'mesa-8': 8,
      'mesa-redonda-4': 4,
      'mesa-reuniao-8': 8,
    } as const;
    for (const [id, n] of Object.entries(counts) as [keyof typeof counts, number][]) {
      const set = DINING_SETS[id];
      expect(set.chairs, id).toHaveLength(n);
      const t = set.table;
      for (const c of set.chairs) {
        const overlapsTable =
          c.x < t.x + t.w - 1e-9 &&
          c.x + c.w > t.x + 1e-9 &&
          c.y < t.y + t.h - 1e-9 &&
          c.y + c.h > t.y + 1e-9;
        expect(overlapsTable, id).toBe(false);
      }
    }
    expect(searchCatalog('jantar').map((i) => i.category)).toEqual(
      expect.arrayContaining(['Sala de jantar']),
    );
  });

  it('cor escolhida: vaso nas plantas, folhagem na árvore, carroceria no carro', () => {
    const main = (id: string) => mainMaterial(furnitureBlocks(id));
    expect(main('planta-grande')).toBe('white');
    expect(main('palmeira-vaso')).toBe('white');
    expect(main('arvore')).toBe('plant');
    expect(main('carro')).toBe('white');
    expect(main('tapete')).toBe('fabric');
    expect(CATALOG.filter((i) => i.hitWholeBox).map((i) => i.id)).toEqual(['vaga']);
    expect(searchCatalog('ombrelone').map((i) => i.id)).toEqual(['guarda-sol']);
  });

  it('forma em mm a partir do centro; espelhar inverte na largura', () => {
    const rect = { t: 'rect', x: 0, y: 0, w: 0.25, h: 0.5 } as const;
    expect(placeShape(rect, { w: 2000, h: 1000, mirrored: false })).toMatchObject({
      x: -1000,
      y: -500,
      width: 500,
      height: 500,
    });
    expect(placeShape(rect, { w: 2000, h: 1000, mirrored: true })).toMatchObject({ x: 500 });
  });

  it('camada "Móveis" nova entra logo abaixo das paredes', () => {
    let doc = createEmptyDocument();
    doc = produce(
      doc,
      wallDrawn({
        layer: createLayer('Paredes'),
        from: { kind: 'point', point: { x: 0, y: 0 } },
        to: { kind: 'point', point: { x: 3000, y: 0 } },
        thicknessMm: 100,
      }).command.run,
    );
    const layer = createLayer('Móveis');
    const sofa = createFurnitureElement({
      layerId: layer.id,
      catalogId: 'sofa-3',
      center: { x: 1000, y: 600 },
      rotationDeg: 0,
      widthMm: 2100,
      depthMm: 850,
      tallMm: 850,
    });
    doc = produce(doc, furniturePlaced(layer, sofa, 'Sofá').run);
    expect(parseDocument(doc).ok).toBe(true);
    const names = doc.layers.map((l) => l.name);
    expect(names.indexOf('Móveis')).toBe(names.indexOf('Paredes') - 1);
    expect(furnitureLayerId(doc)).toBe(layer.id);
    // Ambiente criado depois: o piso fica abaixo dos móveis.
    const roomsLayer = createLayer('Ambientes');
    doc = produce(
      doc,
      roomCreated(
        roomsLayer,
        createRoomElement({
          layerId: roomsLayer.id,
          name: 'Sala',
          boundary: {
            kind: 'free',
            points: [
              { x: 0, y: 100 },
              { x: 3000, y: 100 },
              { x: 3000, y: 2000 },
            ],
          },
        }),
      ).run,
    );
    expect(doc.layers.map((l) => l.name)).toEqual(['Camada 1', 'Ambientes', 'Móveis', 'Paredes']);
    expect(() => {
      produce(doc, (d) => {
        addFurniture(d, 'nao-existe', sofa);
      });
    }).toThrow();
  });
});
