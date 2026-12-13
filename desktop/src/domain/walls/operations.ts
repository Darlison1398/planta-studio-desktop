import { MIN_WALL_LENGTH_MM, type ProjectDocument } from '../model/document';
import { createWallElement, type WallElement } from '../model/elements';
import type { Id, Point } from '../model/primitives';
import { roundMm } from '../units/length';
import { distance, projectOnSegment, walls } from './geometry';
import { WallError } from './errors';
import { openingSpan, openingsOnWall } from './openings';
import { captureLinks, restoreLinks } from './links';

/** Onde começa ou termina uma parede nova. */
export type WallEndpoint =
  /** Num nó existente (conecta). */
  | { kind: 'node'; nodeId: Id }
  /** No eixo de uma parede existente (divide a parede: junção em T). */
  | { kind: 'wall'; wallId: Id; point: Point }
  /** Num ponto livre (cria nó). */
  | { kind: 'point'; point: Point };

export interface DrawWallInput {
  layerId: Id;
  from: WallEndpoint;
  to: WallEndpoint;
  thicknessMm?: number;
  heightMm?: number;
  /** Ids gerados por quem chama (o comando), para serem conhecidos antes de executar. */
  ids: { wall: Id; fromNode: Id; toNode: Id; fromSplit: Id; toSplit: Id };
}

export { WallError } from './errors';

/** Nó com coordenadas arredondadas a 0,001 mm (remove ruído de projeções e conversões). */
function makeNode(id: Id, point: Point) {
  return { id, x: roundMm(point.x), y: roundMm(point.y) };
}

/** Camada onde estão as paredes (a mais ao topo que tiver alguma); null se ainda não há. */
export function wallLayerId(doc: ProjectDocument): Id | null {
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const layer = doc.layers[i];
    if (layer?.elementIds.some((id) => doc.elements[id]?.type === 'wall')) return layer.id;
  }
  return null;
}

/**
 * Divide `wall` no ponto mais próximo de `point` no eixo: a parede passa a terminar no nó novo e
 * uma parede nova (mesmas propriedades, logo acima na camada) vai do nó novo ao fim original.
 */
export function splitWall(
  doc: ProjectDocument,
  wall: WallElement,
  point: Point,
  nodeId: Id,
  newWallId: Id,
): void {
  const a = doc.wallNodes[wall.startNodeId];
  const b = doc.wallNodes[wall.endNodeId];
  if (!a || !b) throw new WallError('Parede sem nós');
  const linksBefore = captureLinks(doc);
  const { point: onAxis } = projectOnSegment(point, a, b);
  if (distance(a, onAxis) < MIN_WALL_LENGTH_MM || distance(b, onAxis) < MIN_WALL_LENGTH_MM) {
    throw new WallError('Ponto muito perto da ponta da parede');
  }
  const at = distance(a, onAxis);
  const onWall = openingsOnWall(doc, wall.id);
  if (
    onWall.some((o) => {
      const [from, to] = openingSpan(o);
      return at > from && at < to;
    })
  ) {
    throw new WallError('Ponto dentro de uma porta ou janela');
  }
  doc.wallNodes[nodeId] = makeNode(nodeId, onAxis);
  const rest: WallElement = { ...wall, id: newWallId, startNodeId: nodeId, endNodeId: b.id };
  wall.endNodeId = nodeId;
  doc.elements[rest.id] = rest;
  // Aberturas depois do ponto passam para o pedaço novo.
  for (const o of onWall) {
    if (o.offsetMm > at) {
      o.wallId = rest.id;
      o.offsetMm = roundMm(o.offsetMm - at);
    }
  }
  const layer = doc.layers.find((l) => l.id === wall.layerId);
  if (!layer) throw new WallError('Camada da parede não existe');
  layer.elementIds.splice(layer.elementIds.indexOf(wall.id) + 1, 0, rest.id);
  // Ambientes e cotas que passavam por esta parede: o nó novo entra, as faces são religadas.
  restoreLinks(doc, linksBefore);
}

function resolveEndpoint(
  doc: ProjectDocument,
  endpoint: WallEndpoint,
  nodeId: Id,
  splitId: Id,
  /** Paredes criadas por uma divisão anterior no mesmo desenho (podem conter o ponto agora). */
  alsoConsider: readonly Id[],
): Id {
  switch (endpoint.kind) {
    case 'node':
      if (!(endpoint.nodeId in doc.wallNodes)) throw new WallError('Nó inexistente');
      return endpoint.nodeId;
    case 'point':
      doc.wallNodes[nodeId] = makeNode(nodeId, endpoint.point);
      return nodeId;
    case 'wall': {
      const candidates = [endpoint.wallId, ...alsoConsider]
        .map((id) => doc.elements[id])
        .filter((e): e is WallElement => e?.type === 'wall');
      const nearest = candidates
        .map((wall) => {
          const a = doc.wallNodes[wall.startNodeId];
          const b = doc.wallNodes[wall.endNodeId];
          const d =
            a && b
              ? distance(projectOnSegment(endpoint.point, a, b).point, endpoint.point)
              : Infinity;
          return { wall, d };
        })
        .sort((p, q) => p.d - q.d)[0];
      if (!nearest) throw new WallError('Parede inexistente');
      splitWall(doc, nearest.wall, endpoint.point, nodeId, splitId);
      return nodeId;
    }
  }
}

/**
 * Desenha uma parede entre dois pontos de encaixe, criando nós e dividindo paredes atingidas
 * quando preciso. Lança WallError (e o comando não muda nada) se o resultado for inválido.
 * Devolve os nós usados.
 */
export function drawWall(
  doc: ProjectDocument,
  input: DrawWallInput,
): { startNodeId: Id; endNodeId: Id } {
  const { ids } = input;
  const startNodeId = resolveEndpoint(doc, input.from, ids.fromNode, ids.fromSplit, []);
  const endNodeId = resolveEndpoint(doc, input.to, ids.toNode, ids.toSplit, [ids.fromSplit]);

  const a = doc.wallNodes[startNodeId];
  const b = doc.wallNodes[endNodeId];
  if (!a || !b || startNodeId === endNodeId || distance(a, b) < MIN_WALL_LENGTH_MM) {
    throw new WallError('Parede curta demais');
  }
  const duplicate = walls(doc).some(
    (w) =>
      (w.startNodeId === startNodeId && w.endNodeId === endNodeId) ||
      (w.startNodeId === endNodeId && w.endNodeId === startNodeId),
  );
  if (duplicate) throw new WallError('Já existe uma parede entre esses pontos');

  const layer = doc.layers.find((l) => l.id === input.layerId);
  if (!layer) throw new WallError('Camada de paredes não existe');
  const wall = createWallElement({
    id: ids.wall,
    layerId: layer.id,
    startNodeId,
    endNodeId,
    thicknessMm: input.thicknessMm,
    heightMm: input.heightMm,
  });
  doc.elements[wall.id] = wall;
  layer.elementIds.push(wall.id);
  return { startNodeId, endNodeId };
}
