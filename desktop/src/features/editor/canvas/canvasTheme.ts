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
} as const;
