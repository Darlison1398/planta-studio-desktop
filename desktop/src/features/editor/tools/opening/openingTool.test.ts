import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/domain/model/document';
import { openings } from '@/domain/walls/openings';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useViewportStore } from '@/stores/viewportStore';
import { finishWallChain, wallToolClick } from '../wall/wallTool';
import { useSelectionStore } from '@/stores/selectionStore';
import { flipSelectedOpenings } from '../../selection/editSelection';
import { applyPreview } from '../../selection/wallEditing';
import { openingToolClick } from './openingTool';

const none = { shift: false, alt: false };
const doc = () => useDocumentStore.getState().document;
const lastNotice = () => useNotificationStore.getState().notifications.at(-1)?.title;

describe('ferramentas Porta e Janela', () => {
  beforeEach(() => {
    useDocumentStore.getState().load(createEmptyDocument());
    useNotificationStore.setState({ notifications: [] });
    useViewportStore.setState({ viewport: { scale: 0.1, x: 0, y: 0 } });
    wallToolClick({ x: 0, y: 0 }, none);
    wallToolClick({ x: 4000, y: 0 }, none);
    finishWallChain();
  });

  it('clique sobre a parede coloca a porta (uma entrada no histórico)', () => {
    openingToolClick({ x: 1030, y: 60 }, 'door', false);
    expect(openings(doc())).toMatchObject([{ kind: 'door', offsetMm: 1000, swing: 'left' }]);
    expect(useDocumentStore.getState().past.at(-1)?.label).toBe('Colocar porta');
  });

  it('fora de parede não faz nada; sobreposição avisa', () => {
    openingToolClick({ x: 1000, y: 2000 }, 'window', false);
    expect(openings(doc())).toHaveLength(0);
    openingToolClick({ x: 1000, y: 0 }, 'window', false);
    openingToolClick({ x: 1500, y: 0 }, 'door', false);
    expect(openings(doc())).toHaveLength(1);
    expect(lastNotice()).toBe('Não foi possível colocar a porta');
  });

  it('Alt solta a grade', () => {
    openingToolClick({ x: 1234, y: 0 }, 'window', true);
    expect(openings(doc())[0]?.offsetMm).toBe(1234);
  });

  it('selecionar porta e inverter lado e dobradiça (janelas não têm lado)', () => {
    openingToolClick({ x: 1000, y: 60 }, 'door', false);
    openingToolClick({ x: 3000, y: 0 }, 'window', false);
    const [door, window] = openings(doc());
    useSelectionStore.getState().setSelection([door?.id ?? '', window?.id ?? '']);
    flipSelectedOpenings('swing');
    flipSelectedOpenings('hinge');
    expect(openings(doc())[0]).toMatchObject({ swing: 'right', hinge: 'end' });
    expect(useDocumentStore.getState().past.at(-1)?.label).toBe('Inverter dobradiça');
    expect(openings(doc())[1]).toMatchObject({ swing: window?.swing, hinge: window?.hinge });
  });

  it('a prévia de deslizar muda só a posição exibida', () => {
    openingToolClick({ x: 1000, y: 0 }, 'door', false);
    const [door] = openings(doc());
    const shown = applyPreview(doc(), {
      kind: 'opening',
      id: door?.id ?? '',
      offsetMm: 2500,
      problem: null,
    });
    expect(openings(shown)[0]?.offsetMm).toBe(2500);
    expect(openings(doc())[0]?.offsetMm).toBe(1000);
  });
});
