import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { furniturePlaced, roomCreated, wallDrawn } from '../commands/commands';
import { createEmptyDocument, createLayer, parseDocument } from '../model/document';
import { createFurnitureElement, createRoomElement } from '../model/elements';
import { CATALOG, catalogItem, CATEGORIES, searchCatalog } from './catalog';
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
    expect(searchCatalog('sofa').map((i) => i.id)).toEqual(['sofa-2', 'sofa-3']);
    expect(searchCatalog('GELADEIRA').map((i) => i.id)).toEqual(['geladeira']);
    expect(searchCatalog('privada').map((i) => i.id)).toEqual(['vaso']);
    expect(searchCatalog('  ')).toHaveLength(CATALOG.length);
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
