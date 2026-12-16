import { elementBounds, type Rect } from '../geometry/bounds';
import type { ProjectDocument } from '../model/document';

/*
 * Exportar imagem (docs/export.md): que área sai e em que tamanho.
 */

export interface ExportOptions {
  format: 'png' | 'jpeg';
  size: ExportSize;
  theme: 'print' | 'editor';
  images: boolean;
  grid: boolean;
  dimensions: boolean;
  roomLabels: boolean;
}

export type ExportSize = 'medium' | 'large' | 'xlarge';

/** Lado maior da imagem, em px. */
export const EXPORT_SIZES: Record<ExportSize, number> = {
  medium: 2000,
  large: 4000,
  xlarge: 8000,
};

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  format: 'png',
  size: 'large',
  theme: 'print',
  images: true,
  grid: false,
  dimensions: true,
  roomLabels: true,
};

/**
 * Lado maior da cena desenhada antes de ampliar (px). Textos e traços têm tamanho fixo nessa
 * cena; a ampliação (pixelRatio) os aumenta junto, e a imagem parece igual em qualquer tamanho.
 */
export const EXPORT_BASE_PX = 1200;
export const JPEG_QUALITY = 0.92;

/** Retângulo com tudo o que é visível e entra na exportação, sem margem; null se vazio. */
export function contentBounds(
  doc: ProjectDocument,
  options: Pick<ExportOptions, 'images' | 'dimensions'>,
): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const id of layer.elementIds) {
      const el = doc.elements[id];
      if (!el?.visible) continue;
      if (el.type === 'image' && !options.images) continue;
      if (el.type === 'dimension' && !options.dimensions) continue;
      const b = elementBounds(el, doc);
      if (b.width <= 0 && b.height <= 0) continue;
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Retângulo com tudo o que é visível e entra na exportação, mais a margem; null se vazio. */
export function exportArea(doc: ProjectDocument, options: ExportOptions): Rect | null {
  const b = contentBounds(doc, options);
  if (!b) return null;
  const margin = Math.max(500, 0.05 * Math.max(b.width, b.height));
  return {
    x: b.x - margin,
    y: b.y - margin,
    width: b.width + 2 * margin,
    height: b.height + 2 * margin,
  };
}

export interface ExportLayout {
  /** Cena base (px) e escala (px por mm) dela. */
  baseWidth: number;
  baseHeight: number;
  scale: number;
  /** Ampliação até o tamanho escolhido. */
  pixelRatio: number;
  /** Tamanho final (px). */
  widthPx: number;
  heightPx: number;
}

/** `size`: tamanho escolhido, ou o lado maior em px (prévia). */
export function exportLayout(area: Rect, size: ExportSize | number): ExportLayout {
  const scale = EXPORT_BASE_PX / Math.max(area.width, area.height);
  const baseWidth = Math.max(1, Math.round(area.width * scale));
  const baseHeight = Math.max(1, Math.round(area.height * scale));
  const longSide = typeof size === 'number' ? size : EXPORT_SIZES[size];
  const pixelRatio = longSide / EXPORT_BASE_PX;
  return {
    baseWidth,
    baseHeight,
    scale,
    pixelRatio,
    widthPx: Math.round(baseWidth * pixelRatio),
    heightPx: Math.round(baseHeight * pixelRatio),
  };
}

/** Nome sugerido: o do projeto, sem caracteres problemáticos. */
export function exportFileName(projectName: string, format: ExportOptions['format']): string {
  const stem = projectName.replace(/[\\/:*?"<>|\p{Cc}]/gu, '').trim() || 'planta';
  return `${stem}.${format === 'png' ? 'png' : 'jpg'}`;
}
