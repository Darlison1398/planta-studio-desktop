import { furnitureBlocks, mainMaterial, type Block } from '../furniture/model3d';
import type { FurnitureElement } from '../model/elements';
import type { Point } from '../model/primitives';
import type { Prism } from './scene';

/** Lados do polígono que aproxima um bloco elíptico. */
const ROUND_SEGMENTS = 24;

/**
 * Prismas de um móvel: cada bloco da receita (model3d.ts) levado às medidas reais e posto no
 * documento como o símbolo 2D — centro, rotação (graus, horário na tela) e espelhamento na largura.
 * A cor do móvel, se escolhida, vai para os blocos do material principal da receita.
 */
export function furniturePrisms(element: FurnitureElement): Prism[] {
  const { transform, widthMm: w, heightMm: d, tallMm, mirrored } = element;
  const rad = (transform.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  /** Ponto normalizado do móvel (x na largura, y na profundidade) → mm do documento. */
  const place = (x: number, y: number): Point => {
    const lx = (mirrored ? 0.5 - x : x - 0.5) * w;
    const ly = (y - 0.5) * d;
    return { x: transform.x + lx * cos - ly * sin, y: transform.y + lx * sin + ly * cos };
  };
  const blocks = furnitureBlocks(element.catalogId);
  const main = mainMaterial(blocks);
  return blocks.map((block) => ({
    sourceId: element.id,
    part: 'furniture',
    material: block.material,
    ...(element.color && block.material === main ? { color: element.color } : {}),
    polygon: outline(block).map(([x, y]) => place(x, y)),
    bottomMm: block.z0 * tallMm,
    topMm: block.z1 * tallMm,
  }));
}

/** Contorno normalizado do bloco: retângulo ou elipse inscrita nele. */
function outline(b: Block): [number, number][] {
  if (b.shape === 'box') {
    return [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x + b.w, b.y + b.h],
      [b.x, b.y + b.h],
    ];
  }
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  return Array.from({ length: ROUND_SEGMENTS }, (_, i) => {
    const a = (i / ROUND_SEGMENTS) * 2 * Math.PI;
    return [cx + (b.w / 2) * Math.cos(a), cy + (b.h / 2) * Math.sin(a)];
  });
}
