import type { Point } from '@/domain/model/primitives';

/**
 * Transformação entre o documento (mm) e a tela (px CSS).
 * Tela = documento × scale + (x, y). O zoom nunca altera o documento.
 */
export interface Viewport {
  /** Pixels de tela por milímetro. */
  scale: number;
  /** Posição, em px de tela, da origem (0, 0) do documento. */
  x: number;
  y: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Zoom 100% = 0,1 px/mm, ou seja, 1 m ocupa 100 px. */
export const BASE_SCALE = 0.1;
/** 5%: 1 m = 5 px. */
export const MIN_SCALE = 0.005;
/** 20 000%: 1 mm = 20 px. */
export const MAX_SCALE = 20;
/** Fator dos botões de zoom. */
export const ZOOM_STEP = 1.25;

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

export function documentToScreen(point: Point, vp: Viewport): ScreenPoint {
  return { x: point.x * vp.scale + vp.x, y: point.y * vp.scale + vp.y };
}

export function screenToDocument(point: ScreenPoint, vp: Viewport): Point {
  return { x: (point.x - vp.x) / vp.scale, y: (point.y - vp.y) / vp.scale };
}

/** Aplica zoom mantendo fixo o ponto do documento que está sob `anchor` (ex.: o cursor). */
export function zoomAt(vp: Viewport, anchor: ScreenPoint, factor: number): Viewport {
  const scale = clampScale(vp.scale * factor);
  const docPoint = screenToDocument(anchor, vp);
  return { scale, x: anchor.x - docPoint.x * scale, y: anchor.y - docPoint.y * scale };
}

export function panBy(vp: Viewport, dx: number, dy: number): Viewport {
  return { ...vp, x: vp.x + dx, y: vp.y + dy };
}

/** Viewport com a origem do documento no centro da área visível. */
export function centeredViewport(size: Size, scale = BASE_SCALE): Viewport {
  return { scale: clampScale(scale), x: size.width / 2, y: size.height / 2 };
}

export interface DocumentRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Viewport que enquadra o retângulo do documento (mm) inteiro, com margem em px. */
export function fitViewport(size: Size, rect: DocumentRect, paddingPx = 48): Viewport {
  const availableW = Math.max(1, size.width - paddingPx * 2);
  const availableH = Math.max(1, size.height - paddingPx * 2);
  const scale = clampScale(Math.min(availableW / rect.width, availableH / rect.height));
  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  return { scale, x: size.width / 2 - centerX * scale, y: size.height / 2 - centerY * scale };
}

export function zoomPercent(vp: Viewport): number {
  return Math.round((vp.scale / BASE_SCALE) * 100);
}

const PIXELS_PER_LINE = 16;
const PIXELS_PER_PAGE = 800;
/** Limita o salto de um único evento (mouses com roda "rápida"). */
const MAX_WHEEL_PX = 200;
const WHEEL_SENSITIVITY = 0.0015;

/**
 * Converte um evento de roda em fator de zoom. Exponencial, para que rolar
 * para cima e depois para baixo a mesma distância volte exatamente ao zoom inicial.
 */
export function wheelZoomFactor(deltaY: number, deltaMode: number): number {
  const unit = deltaMode === 1 ? PIXELS_PER_LINE : deltaMode === 2 ? PIXELS_PER_PAGE : 1;
  const px = Math.max(-MAX_WHEEL_PX, Math.min(MAX_WHEEL_PX, deltaY * unit));
  return Math.exp(-px * WHEEL_SENSITIVITY);
}
