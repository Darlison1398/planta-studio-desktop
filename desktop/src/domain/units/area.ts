/** Área em mm² como texto em m² (pt-BR, duas casas): 12345678 → "12,35 m²". */
export function formatArea(mm2: number): string {
  const m2 = mm2 / 1_000_000;
  return `${m2.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
}
