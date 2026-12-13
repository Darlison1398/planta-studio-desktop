import type { Result } from '../result';

/**
 * Comprimento em milímetros: a unidade interna de todo o documento.
 * Exibição e entrada de dados convertem de/para m ou cm.
 */
export type Mm = number;

export type LengthUnit = 'm' | 'cm' | 'mm';

const MM_PER_UNIT: Record<LengthUnit, number> = { m: 1000, cm: 10, mm: 1 };

/** Casas decimais padrão na exibição: arquitetura usa metros com 2 casas ("3,00 m"). */
const DISPLAY_DECIMALS: Record<LengthUnit, { min: number; max: number }> = {
  m: { min: 2, max: 2 },
  cm: { min: 0, max: 1 },
  mm: { min: 0, max: 0 },
};

/** Precisão interna: valores convertidos são arredondados a 0,001 mm para evitar ruído de ponto flutuante. */
const MM_PRECISION = 1000;

/** Arredonda à precisão interna (0,001 mm), removendo ruído de ponto flutuante. */
export function roundMm(value: number): Mm {
  return Math.round(value * MM_PRECISION) / MM_PRECISION;
}

export function toMm(value: number, unit: LengthUnit): Mm {
  return roundMm(value * MM_PER_UNIT[unit]);
}

export function fromMm(mm: Mm, unit: LengthUnit): number {
  return mm / MM_PER_UNIT[unit];
}

const formatters = new Map<string, Intl.NumberFormat>();

function formatterFor(min: number, max: number): Intl.NumberFormat {
  const key = `${String(min)}:${String(max)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
      // Sem separador de milhar ("1200 cm"), para que o texto exibido possa ser lido de volta por parseLength.
      useGrouping: false,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** Formata um comprimento para exibição: formatLength(3000, 'm') → "3,00 m". */
export function formatLength(mm: Mm, unit: LengthUnit, decimals?: number): string {
  const { min, max } =
    decimals === undefined ? DISPLAY_DECIMALS[unit] : { min: decimals, max: decimals };
  const text = formatterFor(min, max).format(fromMm(mm, unit));
  // Evita exibir "-0,00 m" para valores minúsculos negativos.
  return `${/^-0(,0+)?$/.test(text) ? text.slice(1) : text} ${unit}`;
}

const LENGTH_PATTERN = /^(-?\d+(?:[.,]\d+)?|-?[.,]\d+)\s*(mm|cm|m)?$/;

/**
 * Interpreta um comprimento digitado pelo usuário e o converte para mm.
 *
 * Aceita vírgula ou ponto como separador decimal ("3,5", "3.5", ",8") e uma unidade
 * opcional ("350cm", "0,80 m", "120 mm"). Sem unidade, usa `defaultUnit`.
 * Separador de milhar não é aceito: "1.200" significa 1,2.
 */
export function parseLength(input: string, defaultUnit: LengthUnit): Result<Mm> {
  const match = LENGTH_PATTERN.exec(input.trim().toLowerCase());
  if (!match?.[1]) {
    return { ok: false, error: `Medida inválida: "${input}". Exemplos: 3,00 m · 80 cm · 120 mm` };
  }
  const value = Number(match[1].replace(',', '.'));
  const unit = (match[2] as LengthUnit | undefined) ?? defaultUnit;
  return { ok: true, value: toMm(value, unit) };
}
