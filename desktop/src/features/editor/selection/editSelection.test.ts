import { beforeEach, describe, expect, it } from 'vitest';
import { imageImported } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import { createImageElement, type ImageElement } from '@/domain/model/elements';
import { createId } from '@/domain/model/primitives';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { commitGeometry, deleteSelection } from './editSelection';
import { getSelection } from './useSelection';
import { asImage } from '@/test/elements';

const initialDoc = useDocumentStore.getState();
const initialSel = useSelectionStore.getState();
const doc = () => useDocumentStore.getState();

function addImage(name: string): ImageElement {
  const layer = createLayer(name);
  const image = createImageElement({
    layerId: layer.id,
    assetId: createId(),
    name,
    center: { x: 0, y: 0 },
    widthMm: 1000,
    heightMm: 500,
  });
  doc().execute(imageImported(layer, image));
  return image;
}

describe('edição da seleção', () => {
  beforeEach(() => {
    useDocumentStore.setState(initialDoc, true);
    useSelectionStore.setState(initialSel, true);
  });

  it('commitGeometry registra uma entrada para vários elementos, só com os que mudaram', () => {
    const a = addImage('a.png');
    const b = addImage('b.png');
    const c = addImage('c.png');
    commitGeometry('ElementMoved', [
      { id: a.id, transform: { x: 100, y: 0, rotationDeg: 0 }, widthMm: 1000, heightMm: 500 },
      { id: b.id, transform: { x: 100, y: 0, rotationDeg: 0 }, widthMm: 1000, heightMm: 500 },
      { id: c.id, transform: c.transform, widthMm: 1000, heightMm: 500 },
    ]);

    expect(doc().past.at(-1)?.label).toBe('Mover 2 elementos');
    expect(asImage(doc().document.elements[a.id]).transform.x).toBe(100);

    doc().undo();
    expect(asImage(doc().document.elements[a.id]).transform.x).toBe(0);
    expect(asImage(doc().document.elements[b.id]).transform.x).toBe(0);
  });

  it('commitGeometry remove o ruído de ponto flutuante vindo do canvas', () => {
    const a = addImage('a.png');
    commitGeometry('ElementMoved', [
      {
        id: a.id,
        transform: { x: 899.9999999999995, y: -2100.0000000000005, rotationDeg: 0 },
        widthMm: 1000,
        heightMm: 500,
      },
    ]);
    expect(asImage(doc().document.elements[a.id]).transform).toMatchObject({ x: 900, y: -2100 });
  });

  it('commitGeometry sem mudança real não entra no histórico', () => {
    const a = addImage('a.png');
    const before = doc().past.length;
    commitGeometry('ElementResized', [
      { id: a.id, transform: a.transform, widthMm: 1000.0001, heightMm: 500 },
    ]);
    expect(doc().past).toHaveLength(before);
  });

  it('deleteSelection apaga, limpa a seleção e pode ser desfeito', () => {
    const a = addImage('a.png');
    useSelectionStore.getState().setSelection([a.id]);
    deleteSelection();

    expect(doc().document.elements[a.id]).toBeUndefined();
    expect(doc().past.at(-1)?.label).toBe('Apagar a.png');
    expect(useSelectionStore.getState().selectedIds).toEqual([]);

    doc().undo();
    expect(doc().document.elements[a.id]).toBeDefined();
  });

  it('a seleção efetiva ignora elementos que deixaram de existir', () => {
    const a = addImage('a.png');
    useSelectionStore.getState().setSelection([a.id]);
    doc().undo();
    expect(getSelection()).toEqual([]);
  });
});
