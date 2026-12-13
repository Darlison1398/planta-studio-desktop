import type { ProjectDocument, Layer } from './document';
import type { Element } from './elements';

/**
 * Operações sobre o documento. São funções puras: devolvem um documento novo
 * e nunca alteram o recebido. Na tarefa 2.1 passam a ser executadas como
 * comandos, com desfazer/refazer.
 */

/** Adiciona uma camada no topo da pilha. */
export function addLayerOnTop(doc: ProjectDocument, layer: Layer): ProjectDocument {
  if (doc.layers.some((l) => l.id === layer.id)) {
    throw new Error(`Camada ${layer.id} já existe`);
  }
  return { ...doc, layers: [...doc.layers, layer] };
}

/** Adiciona um elemento no topo da camada indicada em `element.layerId`. */
export function addElement(doc: ProjectDocument, element: Element): ProjectDocument {
  if (element.id in doc.elements) {
    throw new Error(`Elemento ${element.id} já existe`);
  }
  const layerIndex = doc.layers.findIndex((l) => l.id === element.layerId);
  const layer = doc.layers[layerIndex];
  if (!layer) {
    throw new Error(`Camada ${element.layerId} não existe`);
  }
  const layers = doc.layers.with(layerIndex, {
    ...layer,
    elementIds: [...layer.elementIds, element.id],
  });
  return { ...doc, layers, elements: { ...doc.elements, [element.id]: element } };
}
