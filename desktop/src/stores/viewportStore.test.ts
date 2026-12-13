import { beforeEach, describe, expect, it } from 'vitest';
import { BASE_SCALE, ZOOM_STEP } from '@/features/editor/viewport/viewport';
import { useViewportStore } from './viewportStore';

const initial = useViewportStore.getState();
const state = () => useViewportStore.getState();

describe('viewportStore', () => {
  beforeEach(() => {
    useViewportStore.setState(initial, true);
  });

  it('na primeira medição centraliza a origem; depois preserva a posição', () => {
    state().setSize({ width: 800, height: 600 });
    expect(state().viewport).toEqual({ scale: BASE_SCALE, x: 400, y: 300 });

    state().panBy(50, 0);
    state().setSize({ width: 500, height: 600 });
    expect(state().viewport.x).toBe(450);
  });

  it('zoomStep aproxima mantendo o centro da tela no mesmo ponto do documento', () => {
    state().setSize({ width: 800, height: 600 });
    state().panBy(-100, 40);
    const before = state().viewport;
    state().zoomStep(1);
    const after = state().viewport;
    expect(after.scale).toBeCloseTo(BASE_SCALE * ZOOM_STEP);
    expect((400 - after.x) / after.scale).toBeCloseTo((400 - before.x) / before.scale, 6);
  });

  it('resetView volta a 100% centralizado', () => {
    state().setSize({ width: 800, height: 600 });
    state().zoomStep(1);
    state().panBy(30, 30);
    state().resetView();
    expect(state().viewport).toEqual({ scale: BASE_SCALE, x: 400, y: 300 });
  });
});
