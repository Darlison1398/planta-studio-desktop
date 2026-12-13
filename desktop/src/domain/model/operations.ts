import type { Layer, ProjectDocument } from './document';
import type { Element } from './elements';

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
