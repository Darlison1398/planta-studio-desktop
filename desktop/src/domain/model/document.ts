import { z } from 'zod';
import type { Result } from '../result';
import { elementSchema } from './elements';
import { createId, idSchema, opacitySchema, positiveMmSchema } from './primitives';

export const CURRENT_SCHEMA_VERSION = 1;

export const documentSettingsSchema = z.object({
  /** Unidade usada para exibir e digitar medidas. Internamente tudo é mm. */
  displayUnit: z.enum(['m', 'cm']),
  /** Passo da grade de encaixe (snap), em mm. */
  gridMm: positiveMmSchema.min(1).max(10_000),
  snapToGrid: z.boolean(),
});
export type DocumentSettings = z.infer<typeof documentSettingsSchema>;

export const layerSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(100),
  visible: z.boolean(),
  locked: z.boolean(),
  opacity: opacitySchema,
  /** Elementos da camada, do fundo para o topo. */
  elementIds: z.array(idSchema),
});
export type Layer = z.infer<typeof layerSchema>;

const documentShape = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  /** Igual ao id do projeto. Nome e datas do projeto ficam no catálogo (SQLite). */
  id: idSchema,
  settings: documentSettingsSchema,
  /** Ordem das camadas: do fundo para o topo. */
  layers: z.array(layerSchema).min(1),
  elements: z.record(idSchema, elementSchema),
});

/**
 * Documento do projeto: a fonte única da composição gráfica.
 *
 * Além da forma, valida a integridade referencial:
 * - ids de camadas únicos;
 * - a chave de cada elemento em `elements` é o próprio id;
 * - cada elemento está em exatamente uma camada, e é a camada indicada em `layerId`;
 * - toda referência de camada aponta para um elemento existente.
 */
export const projectDocumentSchema = documentShape.superRefine((doc, ctx) => {
  const layerIds = new Set<string>();
  const placement = new Map<string, string>(); // elementId → layerId em que aparece

  doc.layers.forEach((layer, layerIndex) => {
    if (layerIds.has(layer.id)) {
      ctx.addIssue({
        code: 'custom',
        path: ['layers', layerIndex, 'id'],
        message: 'Id de camada repetido',
      });
    }
    layerIds.add(layer.id);

    layer.elementIds.forEach((elementId, position) => {
      const path = ['layers', layerIndex, 'elementIds', position];
      const element = doc.elements[elementId];
      if (placement.has(elementId)) {
        ctx.addIssue({ code: 'custom', path, message: 'Elemento listado em mais de uma posição' });
      } else if (!element) {
        ctx.addIssue({ code: 'custom', path, message: 'Elemento inexistente' });
      } else if (element.layerId !== layer.id) {
        ctx.addIssue({ code: 'custom', path, message: 'layerId do elemento não confere' });
      }
      placement.set(elementId, layer.id);
    });
  });

  for (const [key, element] of Object.entries(doc.elements)) {
    if (key !== element.id) {
      ctx.addIssue({ code: 'custom', path: ['elements', key, 'id'], message: 'Chave ≠ id' });
    }
    if (!placement.has(key)) {
      ctx.addIssue({
        code: 'custom',
        path: ['elements', key],
        message: 'Elemento não pertence a nenhuma camada',
      });
    }
  }
});
export type ProjectDocument = z.infer<typeof projectDocumentSchema>;

export const DEFAULT_SETTINGS: DocumentSettings = {
  displayUnit: 'm',
  gridMm: 100,
  snapToGrid: true,
};

export function createLayer(name: string): Layer {
  return { id: createId(), name, visible: true, locked: false, opacity: 1, elementIds: [] };
}

/** Documento novo: sem elementos e com uma camada inicial. */
export function createEmptyDocument(id = createId()): ProjectDocument {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id,
    settings: { ...DEFAULT_SETTINGS },
    layers: [createLayer('Camada 1')],
    elements: {},
  };
}

/**
 * Valida dados vindos de fora (arquivo, banco, versão antiga) e devolve um documento confiável.
 * Quando houver schemaVersion 2, as migrações entram aqui, antes da validação.
 */
export function parseDocument(data: unknown): Result<ProjectDocument> {
  const parsed = projectDocumentSchema.safeParse(data);
  if (parsed.success) return { ok: true, value: parsed.data };
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`)
    .join('; ');
  return { ok: false, error: `Documento inválido — ${details}` };
}
