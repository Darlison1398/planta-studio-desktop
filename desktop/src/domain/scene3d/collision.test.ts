import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { openingPlaced, wallDrawn, type Command } from '../commands/commands';
import {
  createEmptyDocument,
  createLayer,
  parseDocument,
  type ProjectDocument,
} from '../model/document';
import { createOpeningElement, type OpeningKind } from '../model/elements';
import type { Point } from '../model/primitives';
import { walls } from '../walls/geometry';
import { wallLayerId } from '../walls/operations';
import { bestHeading, blockers, collides, firstFree, slideMove } from './collision';
import { buildScene } from './scene';

function run(doc: ProjectDocument, command: Command): ProjectDocument {
  const next = produce(doc, command.run);
  const valid = parseDocument(next);
  if (!valid.ok) throw new Error(valid.error);
  return next;
}

/** Parede de (0,0) a (4000,0), 10 cm; opcionalmente com uma abertura centrada em x = 2000. */
function wallWith(kind?: OpeningKind): ProjectDocument {
  let doc = run(
    createEmptyDocument(),
    wallDrawn({
      layer: createLayer('Paredes'),
      from: { kind: 'point', point: { x: 0, y: 0 } },
      to: { kind: 'point', point: { x: 4000, y: 0 } },
      thicknessMm: 100,
    }).command,
  );
  if (kind) {
    const wall = walls(doc)[0];
    if (!wall) throw new Error('sem parede');
    doc = run(
      doc,
      openingPlaced(
        createOpeningElement({
          layerId: wallLayerId(doc) ?? '',
          wallId: wall.id,
          kind,
          offsetMm: 2000,
        }),
      ),
    );
  }
  return doc;
}

/** Anda em passos de 50 mm de `from` até `to` (como a caminhada faz por quadro). */
function walk(doc: ProjectDocument, from: Point, to: Point): Point {
  const list = blockers(buildScene(doc));
  let p = from;
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 50);
  for (let i = 0; i < steps; i++) {
    p = slideMove(p, { x: (to.x - from.x) / steps, y: (to.y - from.y) / steps }, list);
  }
  return p;
}

describe('colisão da caminhada', () => {
  it('a parede barra: para a um raio de distância da face', () => {
    const end = walk(wallWith(), { x: 1000, y: -1000 }, { x: 1000, y: 1000 });
    expect(end.y).toBeLessThan(-50 - 200 + 1);
    expect(end.y).toBeGreaterThan(-50 - 200 - 60);
  });

  it('pelo vão da porta passa (a folha aberta fica de lado)', () => {
    // A porta abre para +y com dobradiça no início: a folha fica em x ≈ 1630, perto do batente.
    const end = walk(wallWith('door'), { x: 2050, y: -1000 }, { x: 2050, y: 1000 });
    expect(end.y).toBeCloseTo(1000);
  });

  it('pela janela não passa (peitoril e vidro na faixa do corpo)', () => {
    const end = walk(wallWith('window'), { x: 2000, y: -1000 }, { x: 2000, y: 1000 });
    expect(end.y).toBeLessThan(0);
  });

  it('desliza ao longo da parede quando anda na diagonal', () => {
    const list = blockers(buildScene(wallWith()));
    const start = { x: 1000, y: -260 };
    const next = slideMove(start, { x: 100, y: 100 }, list);
    expect(next).toEqual({ x: 1100, y: -260 });
  });

  it('verga acima da cabeça e tinta não bloqueiam; primeiro ponto livre', () => {
    const list = blockers(buildScene(wallWith('door')));
    expect(collides({ x: 2000, y: 0 }, 200, list)).toBe(false); // no meio do vão
    expect(collides({ x: 500, y: 0 }, 200, list)).toBe(true); // dentro da parede
    expect(
      firstFree(
        [
          { x: 500, y: 0 },
          { x: 500, y: -1000 },
        ],
        list,
      ),
    ).toEqual({ x: 500, y: -1000 });
  });
});

describe('direção inicial da caminhada', () => {
  it('vira para o lado com mais espaço (longe da parede)', () => {
    const list = blockers(buildScene(wallWith()));
    // 50 cm abaixo da parede (y < 0): o lado livre é −y, que é yaw 0.
    const yaw = bestHeading({ x: 2000, y: -500 }, list);
    expect(Math.cos(yaw)).toBeGreaterThan(0.9);
  });
});
