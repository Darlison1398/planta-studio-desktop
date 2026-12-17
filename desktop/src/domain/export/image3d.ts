import type { RenderStyle } from '../render/prompt';

/*
 * Exportar imagem da vista 3D (docs/3d.md): proporção, tamanho e nome do arquivo.
 */

export type Aspect3D = '16:9' | '4:3' | '1:1';
export type Size3D = 'fullhd' | '4k';

export interface Export3DOptions {
  format: 'png' | 'jpeg';
  aspect: Aspect3D;
  size: Size3D;
  /** Câmera: a atual (null) ou o id de uma vista salva. */
  viewId: string | null;
  /** Estilo do pedido para IA ("Copiar pedido para IA"). */
  aiStyle: RenderStyle;
}

export const DEFAULT_EXPORT3D_OPTIONS: Export3DOptions = {
  format: 'png',
  aspect: '16:9',
  size: 'fullhd',
  viewId: null,
  aiStyle: 'modern',
};

/** Lado maior da imagem (px). */
export const SIZE3D_PX: Record<Size3D, number> = { fullhd: 1920, '4k': 3840 };

const RATIO: Record<Aspect3D, number> = { '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1 };

/** Largura e altura em px: o lado maior é o do tamanho escolhido. */
export function image3dSize(
  aspect: Aspect3D,
  size: Size3D | number,
): { widthPx: number; heightPx: number } {
  const long = typeof size === 'number' ? size : SIZE3D_PX[size];
  const ratio = RATIO[aspect];
  return ratio >= 1
    ? { widthPx: long, heightPx: Math.round(long / ratio) }
    : { widthPx: Math.round(long * ratio), heightPx: long };
}

/** Nome sugerido: "Projeto - 3D.png" ou "Projeto - Nome da vista.png", sem caracteres problemáticos. */
export function image3dFileName(
  projectName: string,
  viewName: string | null,
  format: Export3DOptions['format'],
): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\p{Cc}]/gu, '').trim();
  const stem = clean(projectName) || 'planta';
  const suffix = clean(viewName ?? '') || '3D';
  return `${stem} - ${suffix}.${format === 'png' ? 'png' : 'jpg'}`;
}
