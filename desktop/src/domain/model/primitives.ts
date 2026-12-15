import { z } from 'zod';

export const idSchema = z.uuid();
export type Id = z.infer<typeof idSchema>;

export function createId(): Id {
  return crypto.randomUUID();
}

/** Comprimento em mm (ver domain/units/length.ts). Zod já rejeita NaN e Infinity. */
export const mmSchema = z.number();
export const positiveMmSchema = z.number().positive();

/** Ponto no documento, em mm. */
export const pointSchema = z.object({ x: mmSchema, y: mmSchema });
export type Point = z.infer<typeof pointSchema>;

export const opacitySchema = z.number().min(0).max(1);

/** Cor escolhida pelo usuário, `#rrggbb` em minúsculas (cores da vista 3D; docs/3d.md). */
export const hexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/, 'Cor inválida (use #rrggbb)');
export type HexColor = z.infer<typeof hexColorSchema>;

/**
 * Posição e rotação de um elemento no documento.
 * `x`/`y` são o **centro** do elemento em mm; a rotação (graus, sentido horário)
 * acontece em torno desse centro, então girar nunca altera a posição.
 */
export const transformSchema = z.object({
  x: mmSchema,
  y: mmSchema,
  rotationDeg: z.number(),
});
export type Transform = z.infer<typeof transformSchema>;
