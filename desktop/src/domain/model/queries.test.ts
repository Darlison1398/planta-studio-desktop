import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { createEmptyDocument, type ProjectDocument } from './document';
import { createImageElement, type ImageElement } from './elements';
import { addElement } from './operations';
import { createId } from './primitives';
import { describeElements, isSelectable, selectableElementsInRect } from './queries';

function setup() {
  let doc = createEmptyDocument();
  const layerId = doc.layers[0]?.id ?? '';
  const make = (name: string, x: number) =>
    createImageElement({
      layerId,
      assetId: createId(),
      name,
      center: { x, y: 0 },
      widthMm: 1000,
      heightMm: 1000,
    });
  const left = make('esquerda', 0);
  const right = make('direita', 5000);
  doc = produce(doc, (d) => {
    addElement(d, left);
    addElement(d, right);
  });
  return { doc, left, right };
}

type Flags = { visible?: boolean; locked?: boolean };

/** Cópia do documento com flags alteradas no elemento e/ou na primeira camada. */
function withFlags(doc: ProjectDocument, target: ImageElement, element: Flags, layer: Flags = {}) {
  return produce(doc, (d) => {
    Object.assign(d.elements[target.id] ?? {}, element);
    Object.assign(d.layers[0] ?? {}, layer);
  });
}

describe('isSelectable', () => {
  it('elemento visível e livre em camada visível e livre', () => {
    const { doc, left } = setup();
    expect(isSelectable(doc, left.id)).toBe(true);
  });

  it.each([
    ['elemento oculto', { visible: false }, {}],
    ['elemento bloqueado', { locked: true }, {}],
    ['camada oculta', {}, { visible: false }],
    ['camada bloqueada', {}, { locked: true }],
  ] as const)('não seleciona %s', (_, element, layer) => {
    const { doc, left } = setup();
    expect(isSelectable(withFlags(doc, left, element, layer), left.id)).toBe(false);
  });

  it('não seleciona elemento inexistente', () => {
    expect(isSelectable(setup().doc, createId())).toBe(false);
  });
});

describe('selectableElementsInRect', () => {
  it('seleciona o que o retângulo toca', () => {
    const { doc, left, right } = setup();
    expect(selectableElementsInRect(doc, { x: -100, y: -100, width: 200, height: 200 })).toEqual([
      left.id,
    ]);
    expect(
      selectableElementsInRect(doc, { x: -1000, y: -1000, width: 7000, height: 2000 }),
    ).toEqual([left.id, right.id]);
  });

  it('ignora elementos bloqueados', () => {
    const { doc, left } = setup();
    const locked = withFlags(doc, left, { locked: true });
    expect(selectableElementsInRect(locked, { x: -100, y: -100, width: 200, height: 200 })).toEqual(
      [],
    );
  });
});

describe('describeElements', () => {
  it('usa o nome de um elemento ou a contagem', () => {
    const { left, right } = setup();
    expect(describeElements([left])).toBe('esquerda');
    expect(describeElements([left, right])).toBe('2 elementos');
  });
});
