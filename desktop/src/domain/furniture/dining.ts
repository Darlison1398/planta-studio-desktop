/*
 * Conjuntos de mesa com cadeiras (docs/furniture.md): a mesma disposição gera o símbolo 2D
 * (catalog.ts) e os blocos 3D (model3d.ts). Tudo na caixa normalizada do catálogo: x de 0 a 1 na
 * largura, y de 0 a 1 na profundidade.
 */

/** Lado da mesa em que a cadeira fica; o encosto fica do lado de fora. */
export type ChairSide = 'top' | 'bottom' | 'left' | 'right';

export interface ChairSpot {
  x: number;
  y: number;
  w: number;
  h: number;
  side: ChairSide;
}

export interface DiningSet {
  /** Medidas da caixa inteira (mesa + cadeiras), mm. */
  widthMm: number;
  depthMm: number;
  table: { x: number; y: number; w: number; h: number; round: boolean };
  chairs: ChairSpot[];
}

/** Parte da cadeira que aparece fora da mesa (mm) e largura dela. */
const CHAIR_OUT_MM = 300;
const CHAIR_W_MM = 450;
/** Folga entre a cadeira e o tampo (mm). */
const GAP_MM = 50;

/**
 * Mesa retangular `tableW × tableD` (mm) com `perSide` cadeiras em cada lado comprido e, se
 * `ends`, uma em cada cabeceira.
 */
export function rectangularSet(
  tableW: number,
  tableD: number,
  perSide: number,
  ends: boolean,
): DiningSet {
  const margin = CHAIR_OUT_MM + GAP_MM;
  const W = tableW + (ends ? 2 * margin : 0);
  const D = tableD + 2 * margin;
  const tx = ends ? margin : 0;
  const chairs: ChairSpot[] = [];
  const cw = CHAIR_W_MM / W;
  for (let i = 0; i < perSide; i++) {
    const cx = (tx + (tableW * (i + 0.5)) / perSide) / W;
    chairs.push({ x: cx - cw / 2, y: 0, w: cw, h: CHAIR_OUT_MM / D, side: 'top' });
    chairs.push({
      x: cx - cw / 2,
      y: 1 - CHAIR_OUT_MM / D,
      w: cw,
      h: CHAIR_OUT_MM / D,
      side: 'bottom',
    });
  }
  if (ends) {
    const ch = CHAIR_W_MM / D;
    chairs.push({ x: 0, y: 0.5 - ch / 2, w: CHAIR_OUT_MM / W, h: ch, side: 'left' });
    chairs.push({
      x: 1 - CHAIR_OUT_MM / W,
      y: 0.5 - ch / 2,
      w: CHAIR_OUT_MM / W,
      h: ch,
      side: 'right',
    });
  }
  return {
    widthMm: W,
    depthMm: D,
    table: { x: tx / W, y: margin / D, w: tableW / W, h: tableD / D, round: false },
    chairs,
  };
}

/** Mesa redonda de diâmetro `diameter` (mm) com quatro cadeiras (uma em cada lado). */
export function roundSet(diameter: number): DiningSet {
  const margin = CHAIR_OUT_MM + GAP_MM;
  const S = diameter + 2 * margin;
  const out = CHAIR_OUT_MM / S;
  const cw = CHAIR_W_MM / S;
  const mid = 0.5 - cw / 2;
  return {
    widthMm: S,
    depthMm: S,
    table: { x: margin / S, y: margin / S, w: diameter / S, h: diameter / S, round: true },
    chairs: [
      { x: mid, y: 0, w: cw, h: out, side: 'top' },
      { x: mid, y: 1 - out, w: cw, h: out, side: 'bottom' },
      { x: 0, y: mid, w: out, h: cw, side: 'left' },
      { x: 1 - out, y: mid, w: out, h: cw, side: 'right' },
    ],
  };
}

export const DINING_SETS = {
  'mesa-2': rectangularSet(800, 800, 1, false),
  'mesa-6': rectangularSet(1800, 900, 3, false),
  'mesa-8': rectangularSet(2200, 1000, 3, true),
  'mesa-redonda-4': roundSet(1100),
  'mesa-reuniao-8': rectangularSet(2400, 1100, 4, false),
  'mesa-jardim': roundSet(900),
} as const satisfies Record<string, DiningSet>;
