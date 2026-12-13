import { produce } from 'immer';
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
  it('adiciona a camada no topo; via Immer o original fica intacto', () => {
    const doc = createEmptyDocument();
    const layer = createLayer('planta.png');
    const next = produce(doc, (draft) => {
      addLayerOnTop(draft, layer);
    });

    expect(next.layers.map((l) => l.name)).toEqual(['Camada 1', 'planta.png']);
    expect(doc.layers).toHaveLength(1);
    expect(parseDocument(next).ok).toBe(true);
  });

  it('recusa id de camada repetido', () => {
    const doc = createEmptyDocument();
    const existing = doc.layers[0] ?? createLayer('x');
    expect(() => {
      addLayerOnTop(doc, existing);
    }).toThrow(/já existe/);
  });
});

describe('addElement', () => {
  it('coloca o elemento no topo da camada e mantém o documento válido', () => {
    const doc = createEmptyDocument();
    const layerId = doc.layers[0]?.id ?? '';
    const first = image(layerId);
    const second = image(layerId);
    addElement(doc, first);
    addElement(doc, second);

    expect(doc.layers[0]?.elementIds).toEqual([first.id, second.id]);
    expect(doc.elements[second.id]).toEqual(second);
    expect(parseDocument(doc).ok).toBe(true);
  });

  it('recusa camada inexistente e elemento repetido', () => {
    const doc = createEmptyDocument();
    expect(() => {
      addElement(doc, image(createId()));
    }).toThrow(/não existe/);

    const element = image(doc.layers[0]?.id ?? '');
    addElement(doc, element);
    expect(() => {
      addElement(doc, element);
    }).toThrow(/já existe/);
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
