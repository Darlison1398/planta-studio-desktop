import { describe, expect, it } from 'vitest';
import type { ProjectDocument } from './document';
import { createEmptyDocument, parseDocument } from './document';
import type { ImageElement } from './elements';
import { createId } from './primitives';

function imageOn(layerId: string, overrides: Partial<ImageElement> = {}): ImageElement {
  return {
    id: createId(),
    layerId,
    type: 'image',
    assetId: createId(),
    transform: { x: 0, y: 0, rotationDeg: 0 },
    widthMm: 10_000,
    heightMm: 8_000,
    opacity: 1,
    visible: true,
    locked: false,
    ...overrides,
  };
}

/** Documento válido com uma imagem na primeira camada. */
function documentWithImage(): { doc: ProjectDocument; image: ImageElement } {
  const doc = createEmptyDocument();
  const layer = doc.layers[0];
  if (!layer) throw new Error('documento vazio sem camada');
  const image = imageOn(layer.id);
  layer.elementIds.push(image.id);
  doc.elements[image.id] = image;
  return { doc, image };
}

function errorOf(data: unknown): string {
  const result = parseDocument(data);
  if (result.ok) throw new Error('esperava documento inválido');
  return result.error;
}

describe('createEmptyDocument', () => {
  it('cria um documento válido com uma camada e configurações padrão', () => {
    const doc = createEmptyDocument();
    expect(parseDocument(doc)).toEqual({ ok: true, value: doc });
    expect(doc.layers).toHaveLength(1);
    expect(doc.settings).toEqual({ displayUnit: 'm', gridMm: 100, snapToGrid: true });
  });

  it('gera ids diferentes a cada chamada', () => {
    expect(createEmptyDocument().id).not.toBe(createEmptyDocument().id);
  });
});

describe('parseDocument', () => {
  it('aceita um documento com elementos e sobrevive a JSON', () => {
    const { doc } = documentWithImage();
    const roundTrip: unknown = JSON.parse(JSON.stringify(doc));
    expect(parseDocument(roundTrip)).toEqual({ ok: true, value: doc });
  });

  it('rejeita versão de esquema desconhecida', () => {
    expect(errorOf({ ...createEmptyDocument(), schemaVersion: 99 })).toMatch(/schemaVersion/);
  });

  it('rejeita documento sem camadas', () => {
    expect(errorOf({ ...createEmptyDocument(), layers: [] })).toMatch(/layers/);
  });

  it('rejeita medidas não positivas e opacidade fora de 0..1', () => {
    const { doc, image } = documentWithImage();
    doc.elements[image.id] = { ...image, widthMm: 0, opacity: 1.5 };
    const error = errorOf(doc);
    expect(error).toMatch(/widthMm/);
    expect(error).toMatch(/opacity/);
  });

  it('rejeita tipo de elemento desconhecido', () => {
    const { doc, image } = documentWithImage();
    const data: unknown = { ...doc, elements: { [image.id]: { ...image, type: 'unicorn' } } };
    expect(errorOf(data)).toMatch(/type/);
  });

  describe('integridade referencial', () => {
    it('rejeita camada que aponta para elemento inexistente', () => {
      const doc = createEmptyDocument();
      doc.layers[0]?.elementIds.push(createId());
      expect(errorOf(doc)).toMatch(/Elemento inexistente/);
    });

    it('rejeita elemento fora de qualquer camada', () => {
      const { doc, image } = documentWithImage();
      if (doc.layers[0]) doc.layers[0].elementIds = [];
      expect(errorOf(doc)).toMatch(/não pertence a nenhuma camada/);
      expect(errorOf(doc)).toContain(image.id);
    });

    it('rejeita elemento cujo layerId não é a camada onde está', () => {
      const { doc, image } = documentWithImage();
      doc.elements[image.id] = { ...image, layerId: createId() };
      expect(errorOf(doc)).toMatch(/layerId do elemento não confere/);
    });

    it('rejeita elemento listado duas vezes', () => {
      const { doc, image } = documentWithImage();
      doc.layers[0]?.elementIds.push(image.id);
      expect(errorOf(doc)).toMatch(/mais de uma posição/);
    });

    it('rejeita chave de elemento diferente do id', () => {
      const { doc, image } = documentWithImage();
      const otherKey = createId();
      doc.elements = { [otherKey]: image };
      if (doc.layers[0]) doc.layers[0].elementIds = [otherKey];
      expect(errorOf(doc)).toMatch(/Chave ≠ id/);
    });

    it('rejeita ids de camada repetidos', () => {
      const doc = createEmptyDocument();
      const [layer] = doc.layers;
      if (layer) doc.layers.push({ ...layer, elementIds: [] });
      expect(errorOf(doc)).toMatch(/Id de camada repetido/);
    });
  });
});
