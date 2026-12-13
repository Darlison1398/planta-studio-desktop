import { z } from 'zod';
import type { Result } from '../result';

/**
 * Registros de persistência como o processo nativo os devolve. São validados com Zod na
 * chegada: a interface não confia em dados de fora, nem do próprio app (ver docs/database.md).
 */

const timestampSchema = z.iso.datetime();

export const projectSummarySchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(200),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  openedAt: timestampSchema.nullable(),
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const revisionKindSchema = z.enum(['manual', 'auto']);
export type RevisionKind = z.infer<typeof revisionKindSchema>;

export const revisionInfoSchema = z.object({
  id: z.number().int().positive(),
  projectId: z.uuid(),
  schemaVersion: z.number().int().positive(),
  kind: revisionKindSchema,
  savedAt: timestampSchema,
});
export type RevisionInfo = z.infer<typeof revisionInfoSchema>;

export const assetInfoSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  mime: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  fileName: z.string().min(1).max(255),
  sizeBytes: z.number().int().positive(),
  widthPx: z.number().int().positive(),
  heightPx: z.number().int().positive(),
  createdAt: timestampSchema,
});
export type AssetInfo = z.infer<typeof assetInfoSchema>;

/**
 * Revisão carregada. `data` é o JSON do documento ainda não validado: quem abre o projeto
 * passa por `parseDocument`, que também cuida de versões antigas do esquema.
 */
export interface StoredRevision {
  info: RevisionInfo;
  data: unknown;
}

/** Revisões automáticas mantidas por projeto (as manuais ficam todas). */
export const MAX_AUTO_REVISIONS = 20;

export const PROJECT_NAME_MAX = 200;

/** Mesma regra do processo nativo (src-tauri/src/validate.rs). */
export function validateProjectName(name: string): Result<string> {
  const trimmed = name.trim();
  const length = Array.from(trimmed).length;
  if (length === 0 || length > PROJECT_NAME_MAX) {
    return { ok: false, error: `O nome precisa ter de 1 a ${String(PROJECT_NAME_MAX)} caracteres` };
  }
  return { ok: true, value: trimmed };
}
