import type { RoomColor } from '@/domain/model/elements';
import type { SceneMaterial } from '@/domain/scene3d/scene';

/** Cores da vista 3D (sem three.js: os painéis usam as cores padrão sem carregar o renderizador). */
export const view3dTheme = {
  background: '#1c1e22',
  /** Cor de cada material da cena (vidro: ver `glassOpacity`). */
  material: {
    wall: '#e6e3dc',
    wood: '#a57a52',
    fabric: '#7d8794',
    cushion: '#d9d4ca',
    white: '#f2f2ef',
    metal: '#8e939b',
    dark: '#2b2e33',
    glass: '#9fcdf0',
    door: '#c49a6c',
    frame: '#f4f3ef',
  } satisfies Record<SceneMaterial, string>,
  glassOpacity: 0.3,
  wallEdge: '#5b5f68',
  ground: '#24272c',
  ceiling: '#f4f3f0',
  ceilingGlow: '#8c8a86',
  gridMajor: '#4a4f58',
  gridMinor: '#353940',
  floor: {
    neutral: '#c9ccd2',
    sand: '#dcc59c',
    sage: '#b4d2b8',
    sky: '#aecbe8',
    rose: '#e6b7c1',
    lavender: '#c9bde8',
  } satisfies Record<RoomColor, string>,
} as const;
