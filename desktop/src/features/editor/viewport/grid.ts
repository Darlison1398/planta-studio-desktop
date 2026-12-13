import { formatLength } from '@/domain/units/length';

/** Distância mínima, em px, entre linhas secundárias da grade. */
const MIN_MINOR_PX = 10;
const LARGEST_STEP_MM = 100_000;
const MINOR_STEPS_MM = [10, 50, 100, 500, 1_000, 5_000, 10_000, 50_000, LARGEST_STEP_MM];

export interface GridSpacing {
  minorMm: number;
  majorMm: number;
}

/**
 * Grade adaptativa: escolhe o menor passo que fique legível no zoom atual.
 * Ex.: em 100% (0,1 px/mm) → linhas a cada 10 cm, destacadas a cada 1 m.
 * É só referência visual; o passo de encaixe (snap) é `settings.gridMm`.
 */
export function gridSpacing(scale: number): GridSpacing {
  const minorMm = MINOR_STEPS_MM.find((step) => step * scale >= MIN_MINOR_PX) ?? LARGEST_STEP_MM;
  return { minorMm, majorMm: minorMm * 10 };
}

export interface ScaleBar {
  lengthMm: number;
  widthPx: number;
  label: string;
}

/**
 * Barra de escala: o maior comprimento "redondo" (1, 2 ou 5 × 10ⁿ mm)
 * que cabe em `maxPx` pixels.
 */
export function scaleBar(scale: number, maxPx = 120): ScaleBar {
  let lengthMm = 1;
  for (let power = 1; power <= 1_000_000; power *= 10) {
    for (const mantissa of [1, 2, 5]) {
      const candidate = mantissa * power;
      if (candidate * scale <= maxPx) lengthMm = candidate;
    }
  }
  const unit = lengthMm >= 1_000 ? 'm' : lengthMm >= 10 ? 'cm' : 'mm';
  return { lengthMm, widthPx: lengthMm * scale, label: formatLength(lengthMm, unit, 0) };
}
