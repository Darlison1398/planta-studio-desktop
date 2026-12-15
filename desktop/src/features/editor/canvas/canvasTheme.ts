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
  roomFill: {
    neutral: 'rgba(170, 176, 190, 0.16)',
    sand: 'rgba(222, 190, 140, 0.22)',
    sage: 'rgba(140, 200, 160, 0.2)',
    sky: 'rgba(120, 175, 235, 0.2)',
    rose: 'rgba(230, 140, 160, 0.2)',
    lavender: 'rgba(175, 150, 230, 0.2)',
  },
  roomLabel: '#f0f1f4',
  roomLabelMuted: 'rgba(240, 241, 244, 0.7)',
  dimension: '#d6dbe6',
  furniture: '#c3c8d2',
  furnitureFill: '#2a2e36',
  door: '#e4e6eb',
  window: '#7cc4ff',
  openingPreviewInvalid: 'rgba(255, 120, 120, 0.9)',
  wallPreviewFill: 'rgba(76, 141, 255, 0.35)',
  snapNode: '#ffb020',
  snapWall: '#3ddc97',
  snapGrid: 'rgba(255, 255, 255, 0.7)',
  suggestion: '#ff3fb4',
  suggestionFill: 'rgba(255, 63, 180, 0.28)',
  suggestionDiscard: 'rgba(255, 120, 120, 0.55)',
  /** Área pintada para remover objetos (desenhada opaca num grupo semitransparente). */
  brush: '#ff4d4d',
  brushOpacity: 0.45,
  label: '#ffffff',
  labelBackground: 'rgba(20, 22, 28, 0.85)',
} as const;
