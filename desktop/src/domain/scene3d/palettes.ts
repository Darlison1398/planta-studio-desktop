import type { HexColor } from '../model/primitives';

/*
 * Sugestões de cor para a vista 3D (docs/3d.md). São só atalhos: qualquer `#rrggbb` vale.
 */

export interface NamedColor {
  name: string;
  hex: HexColor;
}

/** Tintas de parede. */
export const WALL_PAINTS: readonly NamedColor[] = [
  { name: 'Branco gelo', hex: '#f1efe9' },
  { name: 'Palha', hex: '#e9e2d3' },
  { name: 'Areia', hex: '#dccbad' },
  { name: 'Cinza claro', hex: '#cfd1d3' },
  { name: 'Concreto', hex: '#a5a7a8' },
  { name: 'Verde sálvia', hex: '#b5c4a8' },
  { name: 'Azul sereno', hex: '#b7c9d8' },
  { name: 'Rosa antigo', hex: '#d2a9a0' },
  { name: 'Terracota', hex: '#c98a6b' },
  { name: 'Grafite', hex: '#4a4d52' },
];

/** Cores de móvel (material principal: tecido, madeira ou louça, conforme o item). */
export const FURNITURE_COLORS: readonly NamedColor[] = [
  { name: 'Madeira clara', hex: '#c9a57a' },
  { name: 'Madeira média', hex: '#a57a52' },
  { name: 'Madeira escura', hex: '#6b4a33' },
  { name: 'Branco', hex: '#f2f2ef' },
  { name: 'Cinza', hex: '#8e939b' },
  { name: 'Grafite', hex: '#3b3e44' },
  { name: 'Azul', hex: '#4f6d8f' },
  { name: 'Verde', hex: '#6f8a5e' },
  { name: 'Mostarda', hex: '#c99a3b' },
  { name: 'Terracota', hex: '#b8694a' },
];

/** Normaliza o valor de um seletor de cor (`#RRGGBB`) para o formato salvo; null se inválido. */
export function normalizeHex(value: string): HexColor | null {
  const v = value.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(v) ? v : null;
}
