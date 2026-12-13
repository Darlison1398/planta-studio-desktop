import { describe, expect, it } from 'vitest';
import { createEmptyDocument, createLayer, parseDocument } from './document';
import { createImageElement } from './elements';
import { addElement, addLayerOnTop } from './operations';
import { createId } from './primitives';

function image(layerId: string) {
  return createImageElement({
    layerId,
    assetId: createId(),
    name: 'planta.png',
    center: { x: 100, y: -50 },
    widthMm: 12_000,
    heightMm: 8_000,
  });
}

describe('addLayerOnTop', () => {
  it('adiciona a camada no topo sem alterar o original', () => {
    const doc = createEmptyDocument();
    const layer = createLayer('planta.png');
    const next = addLayerOnTop(doc, layer);

    expect(next.layers.map((l) => l.name)).toEqual(['Camada 1', 'planta.png']);
    expect(doc.layers).toHaveLength(1);
    expect(parseDocument(next).ok).toBe(true);
  });

  it('recusa id de camada repetido', () => {
    const doc = createEmptyDocument();
    const [existing] = doc.layers;
    expect(() => existing && addLayerOnTop(doc, existing)).toThrow(/já existe/);
  });
});

describe('addElement', () => {
  it('coloca o elemento no topo da camada e mantém o documento válido', () => {
    const doc = createEmptyDocument();
    const layerId = doc.layers[0]?.id ?? '';
    const first = image(layerId);
    const second = image(layerId);
    const next = addElement(addElement(doc, first), second);

    expect(next.layers[0]?.elementIds).toEqual([first.id, second.id]);
    expect(next.elements[second.id]).toEqual(second);
    expect(parseDocument(next).ok).toBe(true);
    expect(doc.elements).toEqual({});
    expect(doc.layers[0]?.elementIds).toEqual([]);
  });

  it('recusa camada inexistente e elemento repetido', () => {
    const doc = createEmptyDocument();
    expect(() => addElement(doc, image(createId()))).toThrow(/não existe/);

    const element = image(doc.layers[0]?.id ?? '');
    expect(() => addElement(addElement(doc, element), element)).toThrow(/já existe/);
  });
});

describe('createImageElement', () => {
  it('cria imagem visível, desbloqueada, sem rotação e opaca', () => {
    const element = image(createId());
    expect(element).toMatchObject({
      type: 'image',
      transform: { x: 100, y: -50, rotationDeg: 0 },
      opacity: 1,
      visible: true,
      locked: false,
    });
  });
});
