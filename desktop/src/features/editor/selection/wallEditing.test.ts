import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/domain/model/document';
import { walls } from '@/domain/walls/geometry';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { finishWallChain, wallToolClick } from '../tools/wall/wallTool';
import { deleteSelection, duplicateSelection, nudgeSelection } from './editSelection';
import { applyPreview, commitNodeDrop, commitSelectionMove, nodeSnapAt } from './wallEditing';

const none = { shift: false, alt: false };
const doc = () => useDocumentStore.getState().document;
const nodeAt = (x: number, y: number) =>
  Object.values(doc().wallNodes).find((n) => n.x === x && n.y === y)?.id ?? '';
const wallAt = (ax: number, ay: number, bx: number, by: number) =>
  walls(doc()).find(
    (w) =>
      [w.startNodeId, w.endNodeId].includes(nodeAt(ax, ay)) &&
      [w.startNodeId, w.endNodeId].includes(nodeAt(bx, by)),
  )?.id ?? '';

/** L: (0,0) → (3000,0) → (3000,2000). */
function drawCorner() {
  wallToolClick({ x: 0, y: 0 }, none);
  wallToolClick({ x: 3000, y: 0 }, none);
  wallToolClick({ x: 3000, y: 2000 }, none);
  finishWallChain();
}

describe('editar paredes no canvas', () => {
  beforeEach(() => {
    useDocumentStore.getState().load(createEmptyDocument());
    useNotificationStore.setState({ notifications: [] });
    useSelectionStore.getState().clear();
    useViewportStore.setState({ viewport: { scale: 0.1, x: 0, y: 0 } });
    drawCorner();
  });

  it('a prévia desloca nós e imagens sem mudar o documento', () => {
    const before = doc();
    const shown = applyPreview(before, {
      kind: 'move',
      delta: { x: 0, y: 500 },
      nodeIds: new Set([nodeAt(0, 0)]),
      imageIds: new Set(),
    });
    expect(shown.wallNodes[nodeAt(0, 0)]).toMatchObject({ x: 0, y: 500 });
    expect(doc()).toBe(before);
    expect(applyPreview(before, null)).toBe(before);
  });

  it('mover a seleção: uma entrada no histórico; recusa vira aviso', () => {
    useSelectionStore.getState().setSelection([wallAt(0, 0, 3000, 0)]);
    commitSelectionMove({ x: 0, y: 500 });
    expect(nodeAt(3000, 500)).not.toBe('');
    expect(useDocumentStore.getState().past.at(-1)?.label).toBe('Mover parede');

    commitSelectionMove({ x: 0, y: 1500 }); // a parede vertical ficaria com 0 mm
    expect(useNotificationStore.getState().notifications.at(-1)?.title).toBe(
      'Não foi possível mover',
    );
  });

  it('setas movem paredes; duplicar e apagar funcionam com paredes', () => {
    useSelectionStore.getState().setSelection(walls(doc()).map((w) => w.id));
    nudgeSelection(1, 0, false);
    expect(nodeAt(100, 0)).not.toBe('');
    duplicateSelection();
    expect(walls(doc())).toHaveLength(4);
    deleteSelection();
    expect(walls(doc())).toHaveLength(2);
  });

  it('o encaixe do canto arrastado ignora o próprio canto e as paredes dele', () => {
    const corner = nodeAt(3000, 0);
    expect(nodeSnapAt(corner, { x: 3010, y: 10 }, false)).toMatchObject({ kind: 'grid' });
    expect(nodeSnapAt(corner, { x: 30, y: 20 }, false)).toMatchObject({
      kind: 'node',
      nodeId: nodeAt(0, 0),
    });
    expect(nodeSnapAt(corner, { x: 33, y: 27 }, true)).toMatchObject({
      kind: 'free',
      point: { x: 33, y: 27 },
    });
  });

  it('soltar um canto sobre outro une os dois (paredes que ficariam repetidas viram uma)', () => {
    const end = nodeAt(3000, 2000);
    commitNodeDrop(end, nodeSnapAt(end, { x: 20, y: 20 }, false));
    expect(walls(doc())).toHaveLength(1);
    expect(Object.keys(doc().wallNodes)).toHaveLength(2);
    expect(useDocumentStore.getState().past.at(-1)?.label).toBe('Ligar canto de parede');
  });
});
