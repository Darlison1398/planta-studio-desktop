import type { OpeningElement } from '../model/elements';
import type { Point } from '../model/primitives';
import { framePoint, openingSpan, SLIDING_OVERLAP_MM, type WallFrame } from '../walls/openings';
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
    doorLeaves(f, o, { from: from + p, to: to - p, bottom, top: top - p, frameV: v }, add);
  }
  return out;
}

type AddPrism = (
  part: Prism['part'],
  material: Prism['material'],
  polygon: Point[],
  bottom: number,
  top: number,
) => void;

/** Vão livre dentro do batente. */
interface Clear {
  from: number;
  to: number;
  bottom: number;
  top: number;
  /** Face externa do batente (|v|). */
  frameV: number;
}

/** Perfil das folhas de vidro (mm). */
const STILE_MM = 45;

/** Folha de vidro com moldura (porta de correr de 2 folhas), entre v0 e v1. */
function glassLeaf(
  f: WallFrame,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  c: Clear,
  add: AddPrism,
) {
  const s = Math.min(STILE_MM, (u1 - u0) / 4);
  add('leaf', 'frame', rect(f, u0, u0 + s, v0, v1), c.bottom, c.top);
  add('leaf', 'frame', rect(f, u1 - s, u1, v0, v1), c.bottom, c.top);
  add('leaf', 'frame', rect(f, u0 + s, u1 - s, v0, v1), c.bottom, c.bottom + 2 * s);
  add('leaf', 'frame', rect(f, u0 + s, u1 - s, v0, v1), c.top - s, c.top);
  const g = (v0 + v1) / 2;
  add(
    'glass',
    'glass',
    rect(f, u0 + s, u1 - s, g - GLASS_MM / 2, g + GLASS_MM / 2),
    c.bottom + 2 * s,
    c.top - s,
  );
}

/**
 * Folhas da porta, como no símbolo da planta: de abrir a 90° (uma ou duas), de correr aparente
 * aberta ao lado do vão (com o trilho), embutida quase toda dentro da parede, e de 2 folhas com
 * uma aberta por trás da outra.
 */
function doorLeaves(f: WallFrame, o: OpeningElement, c: Clear, add: AddPrism): void {
  const s = o.swing === 'left' ? 1 : -1;
  const width = c.to - c.from;
  const toStart = o.hinge === 'start';
  const swing = (hingeU: number, leafWidth: number, inward: 1 | -1) => {
    const [u0, u1] = inward === 1 ? [hingeU, hingeU + LEAF_MM] : [hingeU - LEAF_MM, hingeU];
    add('leaf', 'door', rect(f, u0, u1, s * f.half, s * (f.half + leafWidth)), c.bottom, c.top);
  };
  switch (o.style) {
    case 'single':
      if (toStart) swing(c.from, width, 1);
      else swing(c.to, width, -1);
      return;
    case 'double':
      swing(c.from, width / 2, 1);
      swing(c.to, width / 2, -1);
      return;
    case 'sliding': {
      // Aberta: ao lado do vão, na face da parede, pendurada num trilho sobre o vão.
      const w = width + 2 * SLIDING_OVERLAP_MM;
      const [u0, u1] = toStart ? [c.from - w, c.from] : [c.to, c.to + w];
      const v0 = s * c.frameV;
      const v1 = s * (c.frameV + LEAF_MM);
      add('leaf', 'door', rect(f, u0, u1, v0, v1), c.bottom + 10, c.top);
      const [r0, r1] = toStart
        ? [u0, c.to + SLIDING_OVERLAP_MM]
        : [c.from - SLIDING_OVERLAP_MM, u1];
      add('leaf', 'metal', rect(f, r0, r1, v0, v1), c.top, c.top + 40);
      return;
    }
    case 'pocket': {
      // Quase toda dentro da parede: aparece só a ponta com o puxador.
      const visible = Math.min(80, width / 4);
      const [u0, u1] = toStart
        ? [c.from - width + visible, c.from + visible]
        : [c.to - visible, c.to + width - visible];
      add('leaf', 'door', rect(f, u0, u1, -LEAF_MM / 2, LEAF_MM / 2), c.bottom, c.top);
      return;
    }
    case 'sliding-double': {
      // Dois trilhos; a folha de um trilho fica fechada e a do outro aberta por trás dela.
      const half = width / 2 + SLIDING_OVERLAP_MM / 2;
      const v = Math.min(f.half / 2, LEAF_MM);
      glassLeaf(f, c.from, c.from + half, v - LEAF_MM / 2, v + LEAF_MM / 2, c, add);
      glassLeaf(f, c.from + 20, c.from + 20 + half, -v - LEAF_MM / 2, -v + LEAF_MM / 2, c, add);
      return;
    }
  }
}
