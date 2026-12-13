import type { Result } from '../result';

const DECIMAL_PATTERN = /^-?(\d+([.,]\d+)?|[.,]\d+)$/;

/** Lê um número digitado aceitando vírgula ou ponto decimal ("45,5", "45.5", ",5"). */
export function parseDecimal(input: string): Result<number> {
  const text = input.trim();
  if (!DECIMAL_PATTERN.test(text)) {
    return { ok: false, error: `Número inválido: "${input}"` };
  }
  return { ok: true, value: Number(text.replace(',', '.')) };
}

const formatters = new Map<number, Intl.NumberFormat>();

/** Formata em pt-BR, sem separador de milhar e com até `maxDecimals` casas ("45,5", "90"). */
export function formatDecimal(value: number, maxDecimals = 2): string {
  let formatter = formatters.get(maxDecimals);
  if (!formatter) {
    formatter = new Intl.NumberFormat('pt-BR', {
      maximumFractionDigits: maxDecimals,
      useGrouping: false,
    });
    formatters.set(maxDecimals, formatter);
  }
  const text = formatter.format(value);
  return text === '-0' ? '0' : text;
}
