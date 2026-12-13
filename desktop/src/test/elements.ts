import type { Element, ImageElement } from '@/domain/model/elements';

/** Nos testes: afirma que o elemento existe e é uma imagem. */
export function asImage(element: Element | undefined): ImageElement {
  if (element?.type !== 'image') throw new Error(`esperava imagem, veio ${String(element?.type)}`);
  return element;
}
