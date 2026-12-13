import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/domain/model/document';
import { openings } from '@/domain/walls/openings';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useViewportStore } from '@/stores/viewportStore';
import { finishWallChain, wallToolClick } from '../wall/wallTool';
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
});
