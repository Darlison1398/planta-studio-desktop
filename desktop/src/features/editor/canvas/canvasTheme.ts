/**
 * Cores usadas dentro do canvas (o Konva desenha em <canvas>, onde classes CSS não se aplicam).
 * Um tema claro futuro trocará este objeto junto com as variáveis --ps-* do CSS.
 */
export const canvasTheme = {
  gridMinor: 'rgba(255, 255, 255, 0.045)',
  gridMajor: 'rgba(255, 255, 255, 0.1)',
  axis: 'rgba(76, 141, 255, 0.45)',
  missingAsset: 'rgba(255, 120, 120, 0.8)',
  selection: '#4c8dff',
  selectionFill: 'rgba(76, 141, 255, 0.1)',
  anchorFill: '#ffffff',
  wallFill: '#8a8f99',
  wallStroke: '#e4e6eb',
  door: '#e4e6eb',
  window: '#7cc4ff',
  openingPreviewInvalid: 'rgba(255, 120, 120, 0.9)',
  wallPreviewFill: 'rgba(76, 141, 255, 0.35)',
  snapNode: '#ffb020',
  snapWall: '#3ddc97',
  snapGrid: 'rgba(255, 255, 255, 0.7)',
  label: '#ffffff',
  labelBackground: 'rgba(20, 22, 28, 0.85)',
} as const;
