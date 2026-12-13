import type { ProjectDocument } from '../model/document';
import type { Id, Point } from '../model/primitives';
import { distance, projectOnSegment, walls } from './geometry';
import type { WallEndpoint } from './operations';

export type WallSnap =
  | { kind: 'node'; nodeId: Id; point: Point }
  | { kind: 'wall'; wallId: Id; point: Point }
  | { kind: 'grid'; point: Point }
  | { kind: 'free'; point: Point };

export interface WallSnapOptions {
  /** Distância de captura em mm (derivada de pixels de tela pela ferramenta). */
  toleranceMm: number;
  /** Passo da grade, ou null sem encaixe na grade. */
  gridMm: number | null;
  /** Nós e paredes que não atraem (ex.: o canto sendo arrastado e as paredes dele). */
  exclude?: { nodeIds: ReadonlySet<Id>; wallIds: ReadonlySet<Id> };
}

function visibleWallIds(doc: ProjectDocument): Set<Id> {
  const ids = new Set<Id>();
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    for (const id of layer.elementIds) {
      if (doc.elements[id]?.visible) ids.add(id);
    }
  }
  return ids;
}

/**
 * Encaixe ao desenhar paredes, por prioridade: nó existente → eixo de parede (T) → grade.
 * Só paredes visíveis atraem o cursor.
 */
export function snapWallPoint(
  doc: ProjectDocument,
  raw: Point,
  options: WallSnapOptions,
): WallSnap {
  const visible = visibleWallIds(doc);
  const shown = walls(doc).filter((w) => visible.has(w.id));
  const excludedNodes = options.exclude?.nodeIds;
  const excludedWalls = options.exclude?.wallIds;

  let bestNode: { nodeId: Id; point: Point; d: number } | null = null;
  for (const wall of shown) {
    for (const nodeId of [wall.startNodeId, wall.endNodeId]) {
      const node = doc.wallNodes[nodeId];
      if (!node || excludedNodes?.has(nodeId)) continue;
      const d = distance(node, raw);
      if (d <= options.toleranceMm && (!bestNode || d < bestNode.d)) {
        bestNode = { nodeId, point: { x: node.x, y: node.y }, d };
      }
    }
  }
  if (bestNode) return { kind: 'node', nodeId: bestNode.nodeId, point: bestNode.point };

  let bestWall: { wallId: Id; point: Point; d: number } | null = null;
  for (const wall of shown) {
    const a = doc.wallNodes[wall.startNodeId];
    const b = doc.wallNodes[wall.endNodeId];
    if (!a || !b || excludedWalls?.has(wall.id)) continue;
    const { point, t } = projectOnSegment(raw, a, b);
    if (t <= 0 || t >= 1) continue;
    const d = distance(point, raw);
    if (d <= options.toleranceMm && (!bestWall || d < bestWall.d)) {
      bestWall = { wallId: wall.id, point, d };
    }
  }
  if (bestWall) return { kind: 'wall', wallId: bestWall.wallId, point: bestWall.point };

  if (options.gridMm) {
    const g = options.gridMm;
    return { kind: 'grid', point: { x: Math.round(raw.x / g) * g, y: Math.round(raw.y / g) * g } };
  }
  return { kind: 'free', point: raw };
}

export function snapToEndpoint(snap: WallSnap): WallEndpoint {
  switch (snap.kind) {
    case 'node':
      return { kind: 'node', nodeId: snap.nodeId };
    case 'wall':
      return { kind: 'wall', wallId: snap.wallId, point: snap.point };
    default:
      return { kind: 'point', point: snap.point };
  }
}
