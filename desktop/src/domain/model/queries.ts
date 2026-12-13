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

/**
 * Ids selecionáveis cujo retângulo envolvente toca `rect`, do fundo para o topo. Ambientes só
 * entram se o retângulo os envolver inteiros (senão selecionar paredes pegaria o cômodo junto).
 */
export function selectableElementsInRect(doc: ProjectDocument, rect: Rect): Id[] {
  return doc.layers
    .flatMap((layer) => layer.elementIds)
    .filter((id) => {
      const element = doc.elements[id];
      if (!element || !isSelectable(doc, id)) return false;
      const bounds = elementBounds(element, doc);
      return element.type === 'room' ? rectContains(rect, bounds) : rectsIntersect(bounds, rect);
    });
}

function rectContains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

const TYPE_NAMES = {
  wall: 'parede',
  door: 'porta',
  window: 'janela',
  room: 'ambiente',
  dimension: 'cota',
  furniture: 'móvel',
  image: 'elemento',
} as const;

function typeName(element: Element): string {
  return element.type === 'opening' ? TYPE_NAMES[element.kind] : TYPE_NAMES[element.type];
}

/** Nome para exibir: o dado pelo usuário, ou o do tipo ("Parede", "Porta"…). */
export function elementLabel(element: Element): string {
  if (element.name) return element.name;
  const name = typeName(element);
  return element.type === 'image' ? name : name.charAt(0).toUpperCase() + name.slice(1);
}

/** Texto curto para rótulos de comandos: "planta.png", "parede", "3 paredes", "4 elementos". */
export function describeElements(elements: readonly Element[]): string {
  const [first] = elements;
  if (elements.length === 1 && first) return first.name ?? typeName(first);
  const n = String(elements.length);
  return elements.every((e) => e.type === 'wall') ? `${n} paredes` : `${n} elementos`;
}

/** Retângulo que envolve os elementos indicados (todos, se omitido); null se não houver nenhum. */
export function contentBounds(doc: ProjectDocument, ids?: readonly Id[]): Rect | null {
  const elements = (ids ?? Object.keys(doc.elements))
    .map((id) => doc.elements[id])
    .filter((e): e is Element => !!e && e.visible);
  if (elements.length === 0) return null;
  const rects = elements.map((e) => elementBounds(e, doc));
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.width));
  const maxY = Math.max(...rects.map((r) => r.y + r.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Todos os elementos selecionáveis, do fundo para o topo. */
export function allSelectable(doc: ProjectDocument): Id[] {
  return doc.layers.flatMap((l) => l.elementIds).filter((id) => isSelectable(doc, id));
}

/** Se algum dos elementos pode ir uma posição para frente (+1) ou para trás (-1) na sua camada. */
export function canReorder(doc: ProjectDocument, ids: readonly Id[], direction: 1 | -1): boolean {
  return ids.some((id) => {
    const element = doc.elements[id];
    const layer = element && doc.layers.find((l) => l.id === element.layerId);
    if (!layer) return false;
    const index = layer.elementIds.indexOf(id);
    return direction === 1 ? index < layer.elementIds.length - 1 : index > 0;
  });
}
