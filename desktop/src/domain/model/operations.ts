import type { Layer, ProjectDocument } from './document';
import type { Mm } from '../units/length';
import type { Element } from './elements';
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
  if (!(change.widthMm > 0 && change.heightMm > 0)) {
    throw new Error('Largura e altura devem ser maiores que zero');
  }
  element.transform = change.transform;
  element.widthMm = change.widthMm;
  element.heightMm = change.heightMm;
}

/** Remove elementos do documento e das camadas em que estão. */
export function removeElements(doc: ProjectDocument, ids: readonly Id[]): void {
  const toRemove = new Set(ids);
  for (const id of toRemove) {
    if (!(id in doc.elements)) throw new Error(`Elemento ${id} não existe`);
  }
  for (const layer of doc.layers) {
    if (layer.elementIds.some((id) => toRemove.has(id))) {
      layer.elementIds = layer.elementIds.filter((id) => !toRemove.has(id));
    }
  }
  for (const id of toRemove) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- elements é um mapa por id
    delete doc.elements[id];
  }
}
