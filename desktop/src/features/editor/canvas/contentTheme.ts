import { createContext, useContext } from 'react';
import type { RoomColor } from '@/domain/model/elements';
import { canvasTheme } from './canvasTheme';

/**
 * Cores do conteúdo do documento (paredes, pisos, portas, cotas, móveis). O canvas usa o tema
 * do editor; a exportação pode usar o tema de impressão (docs/export.md).
 */
export interface ContentTheme {
  wallFill: string;
  wallStroke: string;
  roomFill: Record<RoomColor, string>;
  roomLabel: string;
  roomLabelMuted: string;
  missingAsset: string;
  door: string;
  window: string;
  dimension: string;
  furniture: string;
  furnitureFill: string;
}

export const editorContentTheme: ContentTheme = {
  wallFill: canvasTheme.wallFill,
  wallStroke: canvasTheme.wallStroke,
  roomFill: canvasTheme.roomFill,
  roomLabel: canvasTheme.roomLabel,
  roomLabelMuted: canvasTheme.roomLabelMuted,
  missingAsset: canvasTheme.missingAsset,
  door: canvasTheme.door,
  window: canvasTheme.window,
  dimension: canvasTheme.dimension,
  furniture: canvasTheme.furniture,
  furnitureFill: canvasTheme.furnitureFill,
};

/** Tema claro, para papel e mensagens: fundo branco, traços escuros, pisos suaves. */
export const printContentTheme: ContentTheme = {
  wallFill: '#3a3d44',
  wallStroke: '#1d1f24',
  roomFill: {
    neutral: 'rgba(120, 126, 140, 0.10)',
    sand: 'rgba(205, 160, 90, 0.18)',
    sage: 'rgba(90, 160, 110, 0.16)',
    sky: 'rgba(70, 130, 200, 0.14)',
    rose: 'rgba(210, 100, 125, 0.14)',
    lavender: 'rgba(140, 110, 200, 0.15)',
  },
  roomLabel: '#1d1f24',
  roomLabelMuted: '#5a5f6a',
  missingAsset: 'rgba(200, 60, 60, 0.8)',
  door: '#2a2d33',
  window: '#2f6fb3',
  dimension: '#3a3d44',
  furniture: '#4a4f59',
  furnitureFill: '#ffffff',
};

export const BACKGROUNDS = { editor: '#16171a', print: '#ffffff' } as const;

export const ContentThemeContext = createContext<ContentTheme>(editorContentTheme);

export function useContentTheme(): ContentTheme {
  return useContext(ContentThemeContext);
}
