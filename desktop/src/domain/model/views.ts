import { z } from 'zod';
import { idSchema, mmSchema } from './primitives';

/*
 * Vistas 3D salvas (docs/3d.md): câmera de órbita ou de caminhada, com nome. Posições em mm do
 * documento: x/y na planta, z = altura.
 */

export const point3Schema = z.object({ x: mmSchema, y: mmSchema, z: mmSchema });
export type Point3 = z.infer<typeof point3Schema>;

export const VIEW_MODES = ['orbit', 'walk'] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

export const savedViewSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(100),
  mode: z.enum(VIEW_MODES),
  /** Onde está a câmera. */
  position: point3Schema,
  /** Para onde olha (na órbita, também o centro do giro). */
  target: point3Schema,
});
export type SavedView = z.infer<typeof savedViewSchema>;

/** Limite de vistas por projeto (só para conter dados estranhos). */
export const MAX_VIEWS = 100;

/** Nome sugerido para a próxima vista: "Vista N", com N acima dos números já usados. */
export function nextViewName(views: readonly SavedView[]): string {
  const used = views
    .map((v) => /^Vista (\d+)$/.exec(v.name)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number);
  return `Vista ${String(Math.max(0, ...used) + 1)}`;
}
