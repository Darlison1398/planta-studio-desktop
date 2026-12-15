import type { OpeningElement } from '../model/elements';
import type { Point } from '../model/primitives';
import { framePoint, openingSpan, type WallFrame } from '../walls/openings';
import type { Prism } from './scene';

/*
 * Peças 3D de uma porta ou janela, dentro do vão (docs/3d.md): batente em volta, folha da porta
 * aberta a 90° (como o símbolo da planta) e vidro da janela no meio da parede.
 */

/** Largura do perfil do batente (mm), limitada a 1/4 do vão para aberturas pequenas. */
export const FRAME_MM = 30;
/** O batente sobra isto (mm) de cada lado da parede, como a guarnição. */
export const FRAME_PROUD_MM = 10;
/** Espessura da folha da porta e do vidro (mm). */
export const LEAF_MM = 35;
export const GLASS_MM = 8;

/** Retângulo no referencial da parede: `u` ao longo do eixo, `v` para a esquerda. */
function rect(f: WallFrame, u0: number, u1: number, v0: number, v1: number): Point[] {
  return [
    framePoint(f, u0, v0),
    framePoint(f, u1, v0),
    framePoint(f, u1, v1),
    framePoint(f, u0, v1),
  ];
}

/** Peças da abertura `o` na parede de referencial `f` e altura `wallTop`. */
export function openingPrisms(f: WallFrame, o: OpeningElement, wallTop: number): Prism[] {
  const [from, to] = openingSpan(o);
  const bottom = Math.min(o.sillHeightMm, wallTop);
  const top = Math.min(o.sillHeightMm + o.heightMm, wallTop);
  if (top - bottom <= 0) return [];
  const p = Math.min(FRAME_MM, (to - from) / 4, (top - bottom) / 4);
  const v = f.half + FRAME_PROUD_MM;
  const out: Prism[] = [];
  const add = (
    part: Prism['part'],
    material: Prism['material'],
    polygon: Point[],
    b: number,
    t: number,
  ) => out.push({ sourceId: o.id, part, material, polygon, bottomMm: b, topMm: t });

  // Batente: laterais, topo e (na janela) a base.
  add('frame', 'frame', rect(f, from, from + p, -v, v), bottom, top);
  add('frame', 'frame', rect(f, to - p, to, -v, v), bottom, top);
  add('frame', 'frame', rect(f, from + p, to - p, -v, v), top - p, top);
  if (o.kind === 'window')
    add('frame', 'frame', rect(f, from + p, to - p, -v, v), bottom, bottom + p);

  if (o.kind === 'window') {
    add(
      'glass',
      'glass',
      rect(f, from + p, to - p, -GLASS_MM / 2, GLASS_MM / 2),
      bottom + p,
      top - p,
    );
  } else {
    // Folha aberta a 90°, do lado em que abre, girando na dobradiça (encostada no batente).
    const s = o.swing === 'left' ? 1 : -1;
    const leafWidth = to - from - 2 * p;
    const [u0, u1] =
      o.hinge === 'start' ? [from + p, from + p + LEAF_MM] : [to - p - LEAF_MM, to - p];
    add('leaf', 'door', rect(f, u0, u1, s * f.half, s * (f.half + leafWidth)), bottom, top - p);
  }
  return out;
}
