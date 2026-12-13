import type { Layer, ProjectDocument } from '../model/document';
import type { FurnitureElement } from '../model/elements';
import type { Id } from '../model/primitives';
import { wallLayerId } from '../walls/operations';

/** Camada dos móveis (a mais ao topo que tiver algum); null se ainda não há. */
export function furnitureLayerId(doc: ProjectDocument): Id | null {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i];
    if (layer?.elementIds.some((id) => doc.elements[id]?.type === 'furniture')) return layer.id;
  }
  return null;
}

/**
 * Insere o móvel. `layer` novo (objeto) entra logo abaixo da camada das paredes — acima dos
 * pisos dos ambientes — ou no topo, se ainda não há paredes.
 */
export function addFurniture(doc: ProjectDocument, layer: Layer | Id, element: FurnitureElement) {
  let target: Layer | undefined;
  if (typeof layer === 'string') {
    target = doc.layers.find((l) => l.id === layer);
  } else {
    const wallsAt = doc.layers.findIndex((l) => l.id === wallLayerId(doc));
    doc.layers.splice(wallsAt >= 0 ? wallsAt : doc.layers.length, 0, layer);
    target = doc.layers.find((l) => l.id === layer.id);
  }
  if (!target) throw new Error('Camada inexistente');
  doc.elements[element.id] = { ...element, layerId: target.id };
  target.elementIds.push(element.id);
}
