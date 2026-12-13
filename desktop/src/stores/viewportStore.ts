import { create } from 'zustand';
import type { Rect } from '@/domain/geometry/bounds';
import type { Point } from '@/domain/model/primitives';
import {
  BASE_SCALE,
  ZOOM_STEP,
  centeredViewport,
  fitViewport,
  screenToDocument,
  panBy,
  zoomAt,
  type ScreenPoint,
  type Size,
  type Viewport,
} from '@/features/editor/viewport/viewport';

/** Estado da visualização do canvas (interface; não é salvo no documento). */
interface ViewportState {
  /** Tamanho da área de desenho em px; null até a primeira medição. */
  size: Size | null;
  viewport: Viewport;
  /** Posição do cursor no documento (mm), ou null fora do canvas. */
  cursor: Point | null;

  setSize: (size: Size) => void;
  zoomAtPoint: (anchor: ScreenPoint, factor: number) => void;
  /** Zoom pelos botões, centrado na área visível. */
  zoomStep: (direction: 1 | -1) => void;
  panBy: (dx: number, dy: number) => void;
  /** Volta a 100% com a origem do documento no centro. */
  resetView: () => void;
  setCursor: (cursor: Point | null) => void;
  /** Ajusta zoom e posição para mostrar o retângulo (mm) inteiro. */
  fitRect: (rect: Rect) => void;
  /** Ponto do documento no centro da área visível. */
  visibleCenter: () => Point;
}

export const useViewportStore = create<ViewportState>()((set, get) => ({
  size: null,
  viewport: { scale: BASE_SCALE, x: 0, y: 0 },
  cursor: null,

  setSize: (size) => {
    // Na primeira medição, centraliza a origem; depois, redimensionar não move o desenho.
    set((state) => (state.size ? { size } : { size, viewport: centeredViewport(size) }));
  },
  zoomAtPoint: (anchor, factor) => {
    set((state) => ({ viewport: zoomAt(state.viewport, anchor, factor) }));
  },
  zoomStep: (direction) => {
    const { size } = get();
    if (!size) return;
    const center = { x: size.width / 2, y: size.height / 2 };
    get().zoomAtPoint(center, direction === 1 ? ZOOM_STEP : 1 / ZOOM_STEP);
  },
  panBy: (dx, dy) => {
    set((state) => ({ viewport: panBy(state.viewport, dx, dy) }));
  },
  resetView: () => {
    const { size } = get();
    if (size) set({ viewport: centeredViewport(size) });
  },
  setCursor: (cursor) => {
    set({ cursor });
  },
  fitRect: (rect) => {
    const { size } = get();
    if (size) set({ viewport: fitViewport(size, rect) });
  },
  visibleCenter: () => {
    const { size, viewport } = get();
    return size
      ? screenToDocument({ x: size.width / 2, y: size.height / 2 }, viewport)
      : { x: 0, y: 0 };
  },
}));
