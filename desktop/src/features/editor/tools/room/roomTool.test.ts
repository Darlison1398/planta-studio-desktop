import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/domain/model/document';
import { rooms } from '@/domain/rooms/rooms';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { finishWallChain, wallToolClick } from '../wall/wallTool';
import { finishRoomPolygon, roomToolClick, useRoomToolStore } from './roomTool';

const none = { shift: false, alt: false };
const doc = () => useDocumentStore.getState().document;

describe('ferramenta Ambiente', () => {
  beforeEach(() => {
    useDocumentStore.getState().load(createEmptyDocument());
    useNotificationStore.setState({ notifications: [] });
    useViewportStore.setState({ viewport: { scale: 0.1, x: 0, y: 0 } });
    useRoomToolStore.setState({ points: [] });
    for (const [x, y] of [
      [0, 0],
      [3000, 0],
      [3000, 3000],
      [0, 3000],
      [0, 0],
    ] as const) {
      wallToolClick({ x, y }, none);
    }
    finishWallChain();
  });

  it('clique dentro das paredes cria o ambiente ligado, numerado e selecionado', () => {
    roomToolClick({ x: 1500, y: 1500 }, false);
    const [room] = rooms(doc());
    expect(room).toMatchObject({ name: 'Ambiente 1', boundary: { kind: 'walls' } });
    expect(useSelectionStore.getState().selectedIds).toEqual([room?.id]);
    expect(useDocumentStore.getState().past.at(-1)?.label).toBe('Criar ambiente');
  });

  it('fora das paredes desenha polígono livre; fecha clicando no primeiro ponto', () => {
    roomToolClick({ x: 5000, y: 0 }, false);
    roomToolClick({ x: 7000, y: 0 }, false);
    roomToolClick({ x: 7000, y: 2000 }, false);
    roomToolClick({ x: 5030, y: 20 }, false);
    expect(rooms(doc())).toMatchObject([{ boundary: { kind: 'free' } }]);
    expect(useRoomToolStore.getState().points).toEqual([]);
  });

  it('polígono com menos de 3 pontos não vira ambiente; cruzado é recusado', () => {
    roomToolClick({ x: 5000, y: 0 }, false);
    roomToolClick({ x: 7000, y: 0 }, false);
    finishRoomPolygon();
    expect(rooms(doc())).toHaveLength(0);

    for (const [x, y] of [
      [5000, 0],
      [7000, 2000],
      [7000, 0],
      [5000, 2000],
    ] as const) {
      roomToolClick({ x, y }, false);
    }
    finishRoomPolygon();
    expect(rooms(doc())).toHaveLength(0);
    expect(useNotificationStore.getState().notifications.at(-1)?.description).toBe(
      'O contorno se cruza',
    );
  });
});
