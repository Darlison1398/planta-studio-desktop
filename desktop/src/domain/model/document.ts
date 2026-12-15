import { polygonArea, selfIntersects } from '../rooms/polygon';
import { z } from 'zod';
import { MAX_VIEWS, savedViewSchema } from './views';
import type { Result } from '../result';
import { elementSchema } from './elements';
import { createId, idSchema, mmSchema, opacitySchema, positiveMmSchema } from './primitives';

/**
 * Versão do formato. Histórico:
 * 1 — imagens e camadas;
 * 2 — paredes (`wallNodes` + elementos `wall`).
 */
export const CURRENT_SCHEMA_VERSION = 3;

/** Comprimento mínimo de uma parede (eixo), em mm. */
export const MIN_WALL_LENGTH_MM = 10;
/** Folga das checagens de aberturas (ruído de arredondamento). */
export const OPENING_EPSILON_MM = 0.01;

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

/** Ponto do grafo de paredes, em mm. */
export const wallNodeSchema = z.object({ id: idSchema, x: mmSchema, y: mmSchema });
export type WallNode = z.infer<typeof wallNodeSchema>;

const documentShape = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  /** Igual ao id do projeto. Nome e datas do projeto ficam no catálogo (SQLite). */
  id: idSchema,
  settings: documentSettingsSchema,
  /** Ordem das camadas: do fundo para o topo. */
  layers: z.array(layerSchema).min(1),
  elements: z.record(idSchema, elementSchema),
  /** Nós do grafo de paredes (docs/walls.md). */
  wallNodes: z.record(idSchema, wallNodeSchema),
  /** Vistas 3D salvas, na ordem em que aparecem na lista (docs/3d.md). */
  views: z.array(savedViewSchema).max(MAX_VIEWS),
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

  // Grafo de paredes: referências válidas, sem paredes nulas ou repetidas, sem nós soltos.
  const usedNodes = new Set<string>();
  const pairs = new Set<string>();
  for (const [key, element] of Object.entries(doc.elements)) {
    if (element.type !== 'wall') continue;
    const path = ['elements', key];
    const a = doc.wallNodes[element.startNodeId];
    const b = doc.wallNodes[element.endNodeId];
    if (!a || !b) {
      ctx.addIssue({ code: 'custom', path, message: 'Parede aponta para nó inexistente' });
      continue;
    }
    usedNodes.add(a.id).add(b.id);
    if (Math.hypot(b.x - a.x, b.y - a.y) < MIN_WALL_LENGTH_MM) {
      ctx.addIssue({ code: 'custom', path, message: 'Parede mais curta que o mínimo' });
    }
    const pair = [a.id, b.id].sort().join('|');
    if (pairs.has(pair)) {
      ctx.addIssue({ code: 'custom', path, message: 'Parede repetida entre os mesmos nós' });
    }
    pairs.add(pair);
  }
  // Portas e janelas: na parede indicada (mesma camada), cabendo nela, sem sobrepor outra.
  const spans = new Map<string, [number, number][]>();
  for (const [key, element] of Object.entries(doc.elements)) {
    if (element.type !== 'opening') continue;
    const path = ['elements', key];
    const wall = doc.elements[element.wallId];
    const a = wall?.type === 'wall' ? doc.wallNodes[wall.startNodeId] : undefined;
    const b = wall?.type === 'wall' ? doc.wallNodes[wall.endNodeId] : undefined;
    if (wall?.type !== 'wall' || !a || !b) {
      ctx.addIssue({ code: 'custom', path, message: 'Abertura aponta para parede inexistente' });
      continue;
    }
    if (wall.layerId !== element.layerId) {
      ctx.addIssue({ code: 'custom', path, message: 'Abertura fora da camada da parede' });
    }
    const from = element.offsetMm - element.widthMm / 2;
    const to = element.offsetMm + element.widthMm / 2;
    if (from < -OPENING_EPSILON_MM || to > Math.hypot(b.x - a.x, b.y - a.y) + OPENING_EPSILON_MM) {
      ctx.addIssue({ code: 'custom', path, message: 'Abertura não cabe na parede' });
    }
    const list = spans.get(wall.id) ?? [];
    if (list.some(([f, t]) => from < t - OPENING_EPSILON_MM && to > f + OPENING_EPSILON_MM)) {
      ctx.addIssue({ code: 'custom', path, message: 'Aberturas sobrepostas' });
    }
    list.push([from, to]);
    spans.set(wall.id, list);
  }

  // Ambientes: ligados apontam para nós existentes (≥ 3 distintos); livres não se cruzam.
  for (const [key, element] of Object.entries(doc.elements)) {
    if (element.type !== 'room') continue;
    const path = ['elements', key];
    if (element.boundary.kind === 'walls') {
      const ids = element.boundary.nodeIds;
      if (ids.some((id) => !(id in doc.wallNodes)) || new Set(ids).size < 3) {
        ctx.addIssue({ code: 'custom', path, message: 'Ambiente aponta para nó inexistente' });
      }
    } else if (
      polygonArea(element.boundary.points) <= 0 ||
      selfIntersects(element.boundary.points)
    ) {
      ctx.addIssue({ code: 'custom', path, message: 'Polígono do ambiente inválido' });
    }
  }

  // Cotas: pontas ligadas apontam para nó, parede ou abertura existentes.
  for (const [key, element] of Object.entries(doc.elements)) {
    if (element.type !== 'dimension') continue;
    for (const anchor of [element.start, element.end]) {
      const ok =
        anchor.kind === 'point' ||
        (anchor.kind === 'node' && anchor.nodeId in doc.wallNodes) ||
        (anchor.kind === 'face' && doc.elements[anchor.wallId]?.type === 'wall') ||
        (anchor.kind === 'opening' && doc.elements[anchor.openingId]?.type === 'opening');
      if (!ok) {
        ctx.addIssue({
          code: 'custom',
          path: ['elements', key],
          message: 'Cota aponta para elemento inexistente',
        });
      }
    }
  }

  const viewIds = new Set<string>();
  doc.views.forEach((view, i) => {
    if (viewIds.has(view.id)) {
      ctx.addIssue({ code: 'custom', path: ['views', i, 'id'], message: 'Vista repetida' });
    }
    viewIds.add(view.id);
  });

  for (const [key, node] of Object.entries(doc.wallNodes)) {
    if (key !== node.id) {
      ctx.addIssue({ code: 'custom', path: ['wallNodes', key, 'id'], message: 'Chave ≠ id' });
    }
    if (!usedNodes.has(key)) {
      ctx.addIssue({ code: 'custom', path: ['wallNodes', key], message: 'Nó sem parede' });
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
    wallNodes: {},
    views: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Leva dados de versões anteriores à atual, um passo por versão. Não valida: quem valida é o
 * esquema, depois. Versões desconhecidas passam intactas (e o esquema as recusa).
 */
export function migrateDocument(data: unknown): unknown {
  if (!isRecord(data)) return data;
  let current = data;
  if (current.schemaVersion === 1) {
    // 1 → 2: grafo de paredes, vazio.
    current = { ...current, schemaVersion: 2, wallNodes: {} };
  }
  if (current.schemaVersion === 2) {
    // 2 → 3: vistas 3D salvas, nenhuma.
    current = { ...current, schemaVersion: 3, views: [] };
  }
  return current;
}

/**
 * Valida dados vindos de fora (arquivo, banco, versão antiga) e devolve um documento confiável.
 * Documentos de versões anteriores passam antes por `migrateDocument`.
 */
export function parseDocument(data: unknown): Result<ProjectDocument> {
  const parsed = projectDocumentSchema.safeParse(migrateDocument(data));
  if (parsed.success) return { ok: true, value: parsed.data };
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`)
    .join('; ');
  return { ok: false, error: `Documento inválido — ${details}` };
}
