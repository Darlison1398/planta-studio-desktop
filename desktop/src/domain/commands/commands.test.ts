import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { createEmptyDocument, parseDocument, type ProjectDocument } from '../model/document';
import { createImageElement, type ImageElement } from '../model/elements';
import { addElement } from '../model/operations';
import { createId } from '../model/primitives';
import { canReorder, contentBounds } from '../model/queries';
import {
  elementsDuplicated,
  elementsReordered,
  imageObjectsRemoved,
  imageOriginalRestored,
} from './commands';
import { asImage } from '@/test/elements';

function docWith(...names: string[]): { doc: ProjectDocument; els: ImageElement[] } {
  const doc = createEmptyDocument();
  const layerId = doc.layers[0]?.id ?? '';
  const els = names.map((name, i) =>
    createImageElement({
      layerId,
      assetId: createId(),
      name,
      center: { x: i * 2000, y: 0 },
      widthMm: 1000,
      heightMm: 1000,
    }),
  );
  for (const el of els) addElement(doc, el);
  return { doc, els };
}

const order = (doc: ProjectDocument) =>
  (doc.layers[0]?.elementIds ?? []).map((id) => doc.elements[id]?.name);

describe('elementsDuplicated', () => {
  it('cria cópias deslocadas logo acima dos originais, com ids novos', () => {
    const { doc, els } = docWith('a', 'b');
    const [a] = els as [ImageElement];
    const { command, copyIds } = elementsDuplicated([a], { x: 100, y: 100 }, 'a');
    const next = produce(doc, command.run);

    expect(order(next)).toEqual(['a', 'a (cópia)', 'b']);
    const copy = asImage(next.elements[copyIds[0] ?? '']);
    expect(copy.transform).toMatchObject({ x: 100, y: 100 });
    expect(copy.id).not.toBe(a.id);
    expect(copy.assetId).toBe(a.assetId);
    expect(parseDocument(next).ok).toBe(true);
  });
});

describe('elementsReordered', () => {
  it('traz para frente e envia para trás dentro da camada', () => {
    const { doc, els } = docWith('a', 'b', 'c');
    const [a, , c] = els as [ImageElement, ImageElement, ImageElement];
    expect(order(produce(doc, elementsReordered([a.id], 1, 'a').run))).toEqual(['b', 'a', 'c']);
    expect(order(produce(doc, elementsReordered([c.id], -1, 'c').run))).toEqual(['a', 'c', 'b']);
  });

  it('com vários selecionados, mantém a ordem relativa entre eles', () => {
    const { doc, els } = docWith('a', 'b', 'c');
    const [a, b] = els as [ImageElement, ImageElement];
    expect(order(produce(doc, elementsReordered([a.id, b.id], 1, '2').run))).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('canReorder indica quando não há para onde ir', () => {
    const { doc, els } = docWith('a', 'b');
    const [a, b] = els as [ImageElement, ImageElement];
    expect(canReorder(doc, [b.id], 1)).toBe(false);
    expect(canReorder(doc, [a.id], -1)).toBe(false);
    expect(canReorder(doc, [a.id], 1)).toBe(true);
  });
});

describe('contentBounds', () => {
  it('envolve os elementos indicados ou todos', () => {
    const { doc, els } = docWith('a', 'b');
    expect(contentBounds(doc)).toEqual({ x: -500, y: -500, width: 3000, height: 1000 });
    expect(contentBounds(doc, [els[0]?.id ?? ''])).toEqual({
      x: -500,
      y: -500,
      width: 1000,
      height: 1000,
    });
    expect(contentBounds(createEmptyDocument())).toBeNull();
  });
});

describe('remover objetos de uma imagem', () => {
  it('troca o arquivo guardando o original; editar de novo mantém o primeiro original', () => {
    const { doc, els } = docWith('planta.png');
    const img = els[0];
    if (!img) throw new Error('sem imagem');
    const [a1, a2] = [createId(), createId()];
    const first = produce(doc, imageObjectsRemoved(img.id, a1, 'planta.png').run);
    const again = produce(first, imageObjectsRemoved(img.id, a2, 'planta.png').run);
    const edited = asImage(again.elements[img.id]);
    expect(edited.assetId).toBe(a2);
    expect(edited.originalAssetId).toBe(img.assetId);
    expect(edited.transform).toEqual(img.transform);
    expect(parseDocument(again).ok).toBe(true);

    const restored = asImage(
      produce(again, imageOriginalRestored(img.id, 'planta.png').run).elements[img.id],
    );
    expect(restored.assetId).toBe(img.assetId);
    expect(restored.originalAssetId).toBeUndefined();
    expect(() => produce(doc, imageOriginalRestored(img.id, 'planta.png').run)).toThrow();
  });
});
