import { useEffect } from 'react';
import { create } from 'zustand';
import { dimensionCreated } from '@/domain/commands/commands';
import { createLayer, type Layer } from '@/domain/model/document';
import { createDimensionElement } from '@/domain/model/elements';
import type { Id, Point } from '@/domain/model/primitives';
import {
  dimensionLayerId,
  MIN_DIMENSION_MM,
  offsetThrough,
  snapDimensionPoint,
  type DimensionSnap,
} from '@/domain/dimensions/dimensions';
import { WallError } from '@/domain/walls/errors';
import { distance } from '@/domain/walls/geometry';
import { isTextInput } from '@/lib/dom';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import { SNAP_TOLERANCE_PX } from '../wall/wallTool';

/*
 * Ferramenta Cota (docs/dimensions.md): três cliques — ponto inicial, ponto final, afastamento.
 * Pontas encaixam em cantos, bordas de portas/janelas, faces e grade (Alt solta); Shift trava o
 * segundo ponto na horizontal/vertical. Esc cancela.
 */

interface DimensionToolState {
  start: DimensionSnap | null;
  end: DimensionSnap | null;
  shift: boolean;
  alt: boolean;
}

export const useDimensionToolStore = create<DimensionToolState>()(() => ({
  start: null,
  end: null,
  shift: false,
  alt: false,
}));

export function cancelDimension() {
  useDimensionToolStore.setState({ start: null, end: null });
}

/** Onde a ponta encaixa com o cursor em `raw`. */
export function dimensionSnapAt(raw: Point, shift: boolean, alt: boolean): DimensionSnap {
  const { document } = useDocumentStore.getState();
  const scale = useViewportStore.getState().viewport.scale;
  const { start } = useDimensionToolStore.getState();
  const snap = alt
    ? ({ anchor: { kind: 'point', point: raw }, point: raw, kind: 'point' } as const)
    : snapDimensionPoint(document, raw, {
        toleranceMm: SNAP_TOLERANCE_PX / scale,
        gridMm: document.settings.snapToGrid ? document.settings.gridMm : null,
      });
  if (!shift || !start) return snap;
  // Shift: alinha com o ponto inicial (horizontal ou vertical, o mais próximo).
  const dx = Math.abs(snap.point.x - start.point.x);
  const dy = Math.abs(snap.point.y - start.point.y);
  const point =
    dx >= dy ? { x: snap.point.x, y: start.point.y } : { x: start.point.x, y: snap.point.y };
  return { anchor: { kind: 'point', point }, point, kind: 'point' };
}

function targetLayer(): Layer | Id | null {
  const { document } = useDocumentStore.getState();
  const id = dimensionLayerId(document);
  if (!id) return createLayer('Cotas');
  const layer = document.layers.find((l) => l.id === id);
  if (layer && (layer.locked || !layer.visible)) {
    useNotificationStore.getState().notify({
      kind: 'error',
      title: `A camada "${layer.name}" está ${layer.locked ? 'bloqueada' : 'oculta'}`,
      description: 'Desbloqueie ou mostre a camada para criar cotas.',
    });
    return null;
  }
  return id;
}

/** Clique com a ferramenta: 1º ponto, 2º ponto, afastamento (cria a cota). */
export function dimensionToolClick(raw: Point, shift: boolean, alt: boolean) {
  const { start, end } = useDimensionToolStore.getState();
  if (!start) {
    useDimensionToolStore.setState({ start: dimensionSnapAt(raw, false, alt) });
    return;
  }
  if (!end) {
    const snap = dimensionSnapAt(raw, shift, alt);
    if (distance(snap.point, start.point) < MIN_DIMENSION_MM) return;
    useDimensionToolStore.setState({ end: snap });
    return;
  }
  cancelDimension();
  const layer = targetLayer();
  if (!layer) return;
  const dimension = createDimensionElement({
    layerId: typeof layer === 'string' ? layer : layer.id,
    start: start.anchor,
    end: end.anchor,
    offsetMm: offsetThrough(start.point, end.point, raw),
  });
  try {
    useDocumentStore.getState().execute(dimensionCreated(layer, dimension));
    useSelectionStore.getState().setSelection([dimension.id]);
  } catch (error) {
    if (!(error instanceof WallError)) throw error;
    useNotificationStore.getState().notify({
      kind: 'error',
      title: 'Não foi possível criar a cota',
      description: error.message,
    });
  }
}

/** Esc cancela; acompanha Shift e Alt. */
export function useDimensionTool() {
  const tool = useUiStore((s) => s.tool);
  useEffect(() => {
    if (tool !== 'dimension') {
      cancelDimension();
      return;
    }
    const track = (e: KeyboardEvent | PointerEvent) => {
      const state = useDimensionToolStore.getState();
      if (state.shift !== e.shiftKey || state.alt !== e.altKey) {
        useDimensionToolStore.setState({ shift: e.shiftKey, alt: e.altKey });
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      track(e);
      if (e.key !== 'Escape' || isTextInput(e.target, e.key)) return;
      if (!useDimensionToolStore.getState().start) return;
      cancelDimension();
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', track);
    window.addEventListener('pointermove', track);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', track);
      window.removeEventListener('pointermove', track);
    };
  }, [tool]);
}
