import {
  documentSettingsSchema,
  layerSchema,
  type DocumentSettings,
  type Layer,
  type ProjectDocument,
} from './document';
import type { Mm } from '../units/length';
import { healNodes, nodesOfWalls } from '../walls/edit';
import { openingIdsOf } from '../walls/openings';
import { captureLinks, restoreLinks } from '../walls/links';
import { elementSchema, isTransformable, type Element } from './elements';
import type { Id, Transform } from './primitives';

/**
 * Operações sobre o documento, escritas como alterações de um **rascunho**.
 * Nunca são aplicadas ao estado real diretamente: o editor as executa dentro de
 * um comando (domain/commands), e o Immer produz um documento novo e registra
 * o que mudou para desfazer/refazer.
 *
 * Lançam erro em uso inválido (camada inexistente, id repetido); nesse caso
 * o comando inteiro é descartado e o documento fica como estava.
 */

/** Adiciona uma camada no topo da pilha. */
export function addLayerOnTop(doc: ProjectDocument, layer: Layer): void {
  if (doc.layers.some((l) => l.id === layer.id)) {
    throw new Error(`Camada ${layer.id} já existe`);
  }
  doc.layers.push(layer);
}

/** Adiciona um elemento no topo da camada indicada em `element.layerId`. */
export function addElement(doc: ProjectDocument, element: Element): void {
  if (element.id in doc.elements) {
    throw new Error(`Elemento ${element.id} já existe`);
  }
  const layer = doc.layers.find((l) => l.id === element.layerId);
  if (!layer) {
    throw new Error(`Camada ${element.layerId} não existe`);
  }
  layer.elementIds.push(element.id);
  doc.elements[element.id] = element;
}

/** Nova posição, rotação e tamanho de um elemento posicionável. */
export interface GeometryChange {
  id: Id;
  transform: Transform;
  widthMm: Mm;
  heightMm: Mm;
}

export function setElementGeometry(doc: ProjectDocument, change: GeometryChange): void {
  const element = doc.elements[change.id];
  if (!element) throw new Error(`Elemento ${change.id} não existe`);
  if (!isTransformable(element))
    throw new Error('Este elemento não tem posição e rotação próprias');
  if (!(change.widthMm > 0 && change.heightMm > 0)) {
    throw new Error('Largura e altura devem ser maiores que zero');
  }
  element.transform = change.transform;
  element.widthMm = change.widthMm;
  element.heightMm = change.heightMm;
}

/**
 * Remove elementos do documento e das camadas em que estão. Paredes: nós que ficarem soltos
 * somem, e paredes que ficarem alinhadas num nó (T desfeito) voltam a ser uma só.
 */
export function removeElements(doc: ProjectDocument, ids: readonly Id[]): void {
  for (const id of ids) {
    if (!(id in doc.elements)) throw new Error(`Elemento ${id} não existe`);
  }
  const linksBefore = captureLinks(doc);
  // Portas e janelas saem junto com a parede delas.
  const toRemove = new Set([...ids, ...openingIdsOf(doc, ids)]);
  const touchedNodes = nodesOfWalls(doc, toRemove);
  for (const layer of doc.layers) {
    if (layer.elementIds.some((id) => toRemove.has(id))) {
      layer.elementIds = layer.elementIds.filter((id) => !toRemove.has(id));
    }
  }
  for (const id of toRemove) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- elements é um mapa por id
    delete doc.elements[id];
  }
  removeOrphanWallNodes(doc);
  // Ambientes cujo contorno perdeu uma parede viram polígono livre (com o contorno de antes);
  // pontas de cota que perderam a referência são religadas pelo ponto ou ficam fixas.
  restoreLinks(doc, linksBefore);
  healNodes(doc, touchedNodes);
}

/** Apaga nós que não pertencem a nenhuma parede. */
export function removeOrphanWallNodes(doc: ProjectDocument): void {
  const used = new Set<Id>();
  for (const element of Object.values(doc.elements)) {
    if (element.type === 'wall') used.add(element.startNodeId).add(element.endNodeId);
  }
  for (const id of Object.keys(doc.wallNodes)) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- wallNodes é um mapa por id
    if (!used.has(id)) delete doc.wallNodes[id];
  }
}

export type LayerPatch = Partial<Pick<Layer, 'name' | 'visible' | 'locked' | 'opacity'>>;

function findLayer(doc: ProjectDocument, id: Id): Layer {
  const layer = doc.layers.find((l) => l.id === id);
  if (!layer) throw new Error(`Camada ${id} não existe`);
  return layer;
}

/** Altera nome, visibilidade, bloqueio ou opacidade de uma camada (validados pelo esquema). */
export function updateLayer(doc: ProjectDocument, id: Id, patch: LayerPatch): void {
  const layer = findLayer(doc, id);
  const parsed = layerSchema.safeParse({ ...layer, ...patch });
  if (!parsed.success) throw new Error(`Alteração inválida na camada: ${parsed.error.message}`);
  const { name, visible, locked, opacity } = parsed.data;
  Object.assign(layer, { name, visible, locked, opacity });
}

/** Move a camada para a posição `toIndex` (0 = fundo), limitada às posições existentes. */
export function moveLayer(doc: ProjectDocument, id: Id, toIndex: number): void {
  const from = doc.layers.findIndex((l) => l.id === id);
  const layer = doc.layers[from];
  if (!layer) throw new Error(`Camada ${id} não existe`);
  const to = Math.max(0, Math.min(doc.layers.length - 1, toIndex));
  doc.layers.splice(from, 1);
  doc.layers.splice(to, 0, layer);
}

/** Apaga a camada e todos os seus elementos. O documento sempre mantém ao menos uma camada. */
export function removeLayer(doc: ProjectDocument, id: Id): void {
  const layer = findLayer(doc, id);
  if (doc.layers.length === 1) {
    throw new Error('O documento precisa de pelo menos uma camada');
  }
  removeElements(doc, layer.elementIds);
  doc.layers = doc.layers.filter((l) => l.id !== id);
}

/** Campos alteráveis pelo painel. `opacity` só existe em imagens (nas demais, é ignorado). */
export interface ElementPatch {
  name?: string;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
}

/** Altera nome, visibilidade, bloqueio ou opacidade de um elemento (validados pelo esquema). */
export function updateElement(doc: ProjectDocument, id: Id, patch: ElementPatch): void {
  const element = doc.elements[id];
  if (!element) throw new Error(`Elemento ${id} não existe`);
  const parsed = elementSchema.safeParse({ ...element, ...patch });
  if (!parsed.success) throw new Error(`Alteração inválida no elemento: ${parsed.error.message}`);
  doc.elements[id] = parsed.data;
}

/** Altera configurações do documento (unidade, grade, encaixe), validadas pelo esquema. */
export function updateSettings(doc: ProjectDocument, patch: Partial<DocumentSettings>): void {
  const parsed = documentSettingsSchema.safeParse({ ...doc.settings, ...patch });
  if (!parsed.success) throw new Error(`Configuração inválida: ${parsed.error.message}`);
  doc.settings = parsed.data;
}

/** Insere um elemento novo logo acima de `afterId`, na mesma camada (usado ao duplicar). */
export function insertElementAfter(doc: ProjectDocument, element: Element, afterId: Id): void {
  if (element.id in doc.elements) throw new Error(`Elemento ${element.id} já existe`);
  const layer = findLayer(doc, element.layerId);
  const index = layer.elementIds.indexOf(afterId);
  if (index === -1) throw new Error(`Elemento ${afterId} não está na camada ${layer.id}`);
  layer.elementIds.splice(index + 1, 0, element.id);
  doc.elements[element.id] = element;
}

/**
 * Muda a ordem de um elemento dentro da sua camada: +1 traz uma posição para frente, -1 envia
 * para trás. No limite da camada, não faz nada.
 */
export function moveElementInLayer(doc: ProjectDocument, id: Id, direction: 1 | -1): void {
  const element = doc.elements[id];
  if (!element) throw new Error(`Elemento ${id} não existe`);
  const ids = findLayer(doc, element.layerId).elementIds;
  const from = ids.indexOf(id);
  const to = from + direction;
  if (to < 0 || to >= ids.length) return;
  const neighbor = ids[to];
  if (neighbor === undefined) return;
  ids[to] = id;
  ids[from] = neighbor;
}
