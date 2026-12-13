import { beforeEach, describe, expect, it } from 'vitest';
import { dimensions } from '@/domain/dimensions/dimensions';
import { createEmptyDocument } from '@/domain/model/document';
import { useDocumentStore } from '@/stores/documentStore';
import { useViewportStore } from '@/stores/viewportStore';
import { finishWallChain, wallToolClick } from '../wall/wallTool';
import { cancelDimension, dimensionToolClick, useDimensionToolStore } from './dimensionTool';

const doc = () => useDocumentStore.getState().document;

describe('ferramenta Cota', () => {
  beforeEach(() => {
    useDocumentStore.getState().load(createEmptyDocument());
    useViewportStore.setState({ viewport: { scale: 0.1, x: 0, y: 0 } });
    cancelDimension();
    wallToolClick({ x: 0, y: 0 }, { shift: false, alt: false });
    wallToolClick({ x: 4000, y: 0 }, { shift: false, alt: false });
    finishWallChain();
  });

  it('três cliques: pontas encaixadas nos cantos e afastamento pelo terceiro', () => {
    dimensionToolClick({ x: 30, y: 20 }, false, false);
    dimensionToolClick({ x: 3980, y: -30 }, false, false);
    dimensionToolClick({ x: 2000, y: -600 }, false, false);
    const [dim] = dimensions(doc());
    expect(dim).toMatchObject({
      start: { kind: 'node' },
      end: { kind: 'node' },
      offsetMm: -600,
    });
    expect(useDimensionToolStore.getState().start).toBeNull();
    expect(doc().layers.at(-1)?.name).toBe('Cotas');
  });

  it('Shift alinha o segundo ponto; mesmo ponto é ignorado; Esc cancela', () => {
    dimensionToolClick({ x: 1000, y: 2000 }, false, false);
    dimensionToolClick({ x: 1000, y: 2000 }, false, false);
    expect(useDimensionToolStore.getState().end).toBeNull();
    dimensionToolClick({ x: 3000, y: 2370 }, true, false);
    expect(useDimensionToolStore.getState().end?.point).toEqual({ x: 3000, y: 2000 });
    cancelDimension();
    expect(useDimensionToolStore.getState().start).toBeNull();
    expect(dimensions(doc())).toHaveLength(0);
  });
});
