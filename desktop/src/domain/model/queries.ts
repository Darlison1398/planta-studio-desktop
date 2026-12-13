import { elementBounds, rectsIntersect, type Rect } from '../geometry/bounds';
import type { ProjectDocument } from './document';
import type { Element } from './elements';
import type { Id } from './primitives';

/** Elemento visível e desbloqueado, numa camada visível e desbloqueada. */
export function isSelectable(doc: ProjectDocument, id: Id): boolean {
  const element = doc.elements[id];
  if (!element?.visible || element.locked) return false;
  const layer = doc.layers.find((l) => l.id === element.layerId);
  return !!layer && layer.visible && !layer.locked;
}

/** Ids selecionáveis cujo retângulo envolvente toca `rect`, do fundo para o topo. */
export function selectableElementsInRect(doc: ProjectDocument, rect: Rect): Id[] {
  return doc.layers
    .flatMap((layer) => layer.elementIds)
    .filter((id) => {
      const element = doc.elements[id];
      return element && isSelectable(doc, id) && rectsIntersect(elementBounds(element), rect);
    });
}

/** Texto curto para rótulos: o nome do elemento, ou "N elementos". */
export function describeElements(elements: readonly Element[]): string {
  if (elements.length === 1) return elements[0]?.name ?? 'elemento';
  return `${String(elements.length)} elementos`;
}
