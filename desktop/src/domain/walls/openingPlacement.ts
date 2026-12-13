import type { ProjectDocument } from '../model/document';
import { OPENING_DEFAULTS, type OpeningElement, type OpeningKind } from '../model/elements';
import type { Id } from '../model/primitives';
import { walls } from './geometry';
import { openingProblem, toFrame, wallFrame, type WallFrame } from './openings';

/** Onde uma porta/janela nova cairia com o cursor num ponto. */
export interface OpeningPlacement {
  wallId: Id;
  frame: WallFrame;
  kind: OpeningKind;
  offsetMm: number;
  widthMm: number;
  hinge: OpeningElement['hinge'];
  swing: OpeningElement['swing'];
  /** Encaixou no centro da parede. */
  centered: boolean;
  /** Distâncias do nó inicial e do nó final até as bordas da abertura. */
  gaps: [number, number];
  /** Por que não pode ser colocada ali (não cabe, sobrepõe), ou null. */
  problem: string | null;
}

export interface PlacementOptions {
  /** Captura em mm (derivada de pixels pela ferramenta). */
  toleranceMm: number;
  /** Passo da grade ao longo da parede, ou null sem encaixe. */
  gridMm: number | null;
}

/**
 * Posição ao longo da parede: encaixa no centro (dentro da tolerância), senão na grade; fica
 * sempre inteira dentro da parede (se couber).
 */
export function snapOffset(
  frame: WallFrame,
  u: number,
  widthMm: number,
  options: PlacementOptions,
): { offsetMm: number; centered: boolean } {
  const center = frame.length / 2;
  let offset = u;
  const centered = Math.abs(offset - center) <= options.toleranceMm;
  if (centered) offset = center;
  else if (options.gridMm) offset = Math.round(offset / options.gridMm) * options.gridMm;
  offset = Math.min(
    Math.max(offset, widthMm / 2),
    Math.max(widthMm / 2, frame.length - widthMm / 2),
  );
  return { offsetMm: offset, centered };
}

/** Paredes que aceitam aberturas: visíveis, desbloqueadas, em camada visível e desbloqueada. */
function editableWallIds(doc: ProjectDocument): Set<Id> {
  const ids = new Set<Id>();
  for (const layer of doc.layers) {
    if (!layer.visible || layer.locked) continue;
    for (const id of layer.elementIds) {
      const el = doc.elements[id];
      if (el?.type === 'wall' && el.visible && !el.locked) ids.add(id);
    }
  }
  return ids;
}

/**
 * Parede sob o cursor (a mais próxima, dentro da espessura + tolerância) e posição da abertura:
 * encaixa no centro da parede, senão na grade ao longo do eixo; fica sempre inteira dentro da
 * parede. O lado do cursor define para onde a porta abre; a dobradiça fica do lado do canto
 * mais próximo.
 */
export function openingPlacementAt(
  doc: ProjectDocument,
  cursor: { x: number; y: number },
  kind: OpeningKind,
  options: PlacementOptions,
): OpeningPlacement | null {
  const editable = editableWallIds(doc);
  let best: { wallId: Id; frame: WallFrame; u: number; v: number; d: number } | null = null;
  for (const wall of walls(doc)) {
    if (!editable.has(wall.id)) continue;
    const frame = wallFrame(doc, wall);
    if (!frame) continue;
    const { u, v } = toFrame(frame, cursor);
    if (u < 0 || u > frame.length) continue;
    const d = Math.max(0, Math.abs(v) - frame.half);
    if (d <= options.toleranceMm && (!best || d < best.d)) {
      best = { wallId: wall.id, frame, u, v, d };
    }
  }
  if (!best) return null;

  const { frame } = best;
  const widthMm = OPENING_DEFAULTS[kind].widthMm;
  const center = frame.length / 2;
  const { offsetMm: offset, centered } = snapOffset(frame, best.u, widthMm, options);

  const wall = doc.elements[best.wallId];
  const problem =
    wall?.type === 'wall' ? openingProblem(doc, wall, offset, widthMm) : 'Parede inválida';
  return {
    wallId: best.wallId,
    frame,
    kind,
    offsetMm: offset,
    widthMm,
    hinge: offset <= center ? 'start' : 'end',
    swing: best.v >= 0 ? 'left' : 'right',
    centered,
    gaps: [offset - widthMm / 2, frame.length - offset - widthMm / 2],
    problem,
  };
}
