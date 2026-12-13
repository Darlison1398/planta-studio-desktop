import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { createEmptyDocument, createLayer, parseDocument } from './document';
import { createImageElement } from './elements';
import {
  addElement,
  addLayerOnTop,
  moveLayer,
  removeElements,
  removeLayer,
  setElementGeometry,
  updateElement,
  updateLayer,
  updateSettings,
} from './operations';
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

describe('setElementGeometry', () => {
  it('altera posição, rotação e tamanho', () => {
    const doc = createEmptyDocument();
    const element = image(doc.layers[0]?.id ?? '');
    addElement(doc, element);
    setElementGeometry(doc, {
      id: element.id,
      transform: { x: 1, y: 2, rotationDeg: 45 },
      widthMm: 500,
      heightMm: 300,
    });
    expect(doc.elements[element.id]).toMatchObject({
      transform: { x: 1, y: 2, rotationDeg: 45 },
      widthMm: 500,
      heightMm: 300,
    });
  });

  it('recusa tamanho zero e elemento inexistente', () => {
    const doc = createEmptyDocument();
    const element = image(doc.layers[0]?.id ?? '');
    addElement(doc, element);
    const change = { id: element.id, transform: element.transform, widthMm: 0, heightMm: 1 };
    expect(() => {
      setElementGeometry(doc, change);
    }).toThrow(/maiores que zero/);
    expect(() => {
      setElementGeometry(doc, { ...change, id: createId(), widthMm: 1 });
    }).toThrow(/não existe/);
  });
});

describe('removeElements', () => {
  it('remove do mapa e das camadas, mantendo o documento válido', () => {
    const doc = createEmptyDocument();
    const layerId = doc.layers[0]?.id ?? '';
    const a = image(layerId);
    const b = image(layerId);
    addElement(doc, a);
    addElement(doc, b);
    removeElements(doc, [a.id]);

    expect(doc.layers[0]?.elementIds).toEqual([b.id]);
    expect(Object.keys(doc.elements)).toEqual([b.id]);
    expect(parseDocument(doc).ok).toBe(true);
  });

  it('recusa id inexistente sem remover nada', () => {
    const doc = createEmptyDocument();
    const a = image(doc.layers[0]?.id ?? '');
    addElement(doc, a);
    expect(() => {
      removeElements(doc, [a.id, createId()]);
    }).toThrow(/não existe/);
    expect(doc.elements[a.id]).toBeDefined();
  });
});

describe('camadas', () => {
  function twoLayers() {
    const doc = createEmptyDocument();
    const top = createLayer('topo');
    addLayerOnTop(doc, top);
    const element = image(top.id);
    addElement(doc, element);
    return { doc, bottom: doc.layers[0] ?? top, top, element };
  }

  it('updateLayer altera e valida (nome sem espaços nas pontas, não vazio)', () => {
    const { doc, top } = twoLayers();
    updateLayer(doc, top.id, { name: '  Referência  ', visible: false, locked: true });
    expect(doc.layers[1]).toMatchObject({ name: 'Referência', visible: false, locked: true });
    expect(() => {
      updateLayer(doc, top.id, { name: '   ' });
    }).toThrow(/inválida/);
    expect(() => {
      updateLayer(doc, top.id, { opacity: 2 });
    }).toThrow(/inválida/);
  });

  it('moveLayer muda a ordem e limita às posições existentes', () => {
    const { doc, top } = twoLayers();
    moveLayer(doc, top.id, 0);
    expect(doc.layers.map((l) => l.name)).toEqual(['topo', 'Camada 1']);
    moveLayer(doc, top.id, 99);
    expect(doc.layers.map((l) => l.name)).toEqual(['Camada 1', 'topo']);
  });

  it('removeLayer apaga a camada e seus elementos, mas nunca a última', () => {
    const { doc, top, bottom, element } = twoLayers();
    removeLayer(doc, top.id);
    expect(doc.layers.map((l) => l.id)).toEqual([bottom.id]);
    expect(doc.elements[element.id]).toBeUndefined();
    expect(parseDocument(doc).ok).toBe(true);
    expect(() => {
      removeLayer(doc, bottom.id);
    }).toThrow(/pelo menos uma camada/);
  });
});

describe('updateElement / updateSettings', () => {
  it('altera nome e opacidade do elemento, com validação', () => {
    const doc = createEmptyDocument();
    const element = image(doc.layers[0]?.id ?? '');
    addElement(doc, element);
    updateElement(doc, element.id, { name: ' Planta térreo ', opacity: 0.5 });
    expect(doc.elements[element.id]).toMatchObject({ name: 'Planta térreo', opacity: 0.5 });
    expect(() => {
      updateElement(doc, element.id, { opacity: -1 });
    }).toThrow(/inválida/);
    expect(() => {
      updateElement(doc, element.id, { name: '' });
    }).toThrow(/inválida/);
  });

  it('altera configurações com validação', () => {
    const doc = createEmptyDocument();
    updateSettings(doc, { gridMm: 50, displayUnit: 'cm', snapToGrid: false });
    expect(doc.settings).toEqual({ gridMm: 50, displayUnit: 'cm', snapToGrid: false });
    expect(() => {
      updateSettings(doc, { gridMm: 0 });
    }).toThrow(/inválida/);
  });
});
