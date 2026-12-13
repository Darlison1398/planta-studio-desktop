import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/domain/model/document';
import { walls } from '@/domain/walls/geometry';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useViewportStore } from '@/stores/viewportStore';
import {
  commitTypedLength,
  finishWallChain,
  repairWallChain,
  setLengthText,
  useWallToolStore,
  wallToolClick,
} from './wallTool';

const none = { shift: false, alt: false };
const doc = () => useDocumentStore.getState().document;
const click = (x: number, y: number, mods = none) => {
  wallToolClick({ x, y }, mods);
};
const nodes = () => Object.values(doc().wallNodes).map((n) => [n.x, n.y]);

describe('ferramenta Parede', () => {
  beforeEach(() => {
    useDocumentStore.getState().load(createEmptyDocument());
    useNotificationStore.setState({ notifications: [] });
    useViewportStore.setState({ viewport: { scale: 0.1, x: 0, y: 0 } }); // tolerância = 100 mm
    finishWallChain();
  });

  it('cada clique cria uma parede e continua do último ponto (encaixe na grade)', () => {
    click(0, 0);
    click(3004, 12);
    click(3000, 2990);
    expect(walls(doc())).toHaveLength(2);
    expect(nodes()).toEqual([
      [0, 0],
      [3000, 0],
      [3000, 3000],
    ]);
    expect(useDocumentStore.getState().past.map((e) => e.label)).toEqual([
      'Desenhar parede',
      'Desenhar parede',
    ]);
  });

  it('voltar ao primeiro nó fecha o contorno e termina a sequência', () => {
    click(0, 0);
    click(3000, 0);
    click(3000, 3000);
    click(0, 3000);
    click(40, 30); // encaixa no nó inicial
    expect(walls(doc())).toHaveLength(4);
    expect(Object.keys(doc().wallNodes)).toHaveLength(4);
    expect(useWallToolStore.getState().anchor).toBeNull();
  });

  it('clicar sobre o eixo de uma parede cria um T', () => {
    click(0, 0);
    click(4000, 0);
    finishWallChain();
    click(2000, 3000);
    click(2030, 60); // perto do eixo (tolerância 100 mm)
    expect(walls(doc())).toHaveLength(3);
    expect(nodes()).toContainEqual([2030, 0]);
  });

  it('Shift trava em 45°; Alt desliga o encaixe', () => {
    click(0, 0);
    click(2980, 230, { shift: true, alt: false });
    expect(nodes()).toContainEqual([3000, 0]);
    click(3333, 17, { shift: false, alt: true });
    expect(nodes()).toContainEqual([3333, 17]);
  });

  it('comprimento digitado cria a parede com a medida exata na direção do cursor', () => {
    click(0, 0);
    setLengthText('3,45');
    commitTypedLength({ x: 100, y: 0 });
    expect(nodes()).toContainEqual([3450, 0]);
    expect(useWallToolStore.getState().lengthText).toBeNull();

    setLengthText('abc');
    commitTypedLength({ x: 3450, y: 100 });
    expect(useNotificationStore.getState().notifications.at(-1)?.title).toBe(
      'Comprimento inválido',
    );
  });

  it('Ctrl+Z durante o desenho volta a sequência ao nó anterior', () => {
    click(0, 0);
    click(1000, 0);
    click(1000, 1000);
    useDocumentStore.getState().undo();
    repairWallChain();
    expect(useWallToolStore.getState().anchor?.point).toEqual({ x: 1000, y: 0 });
    click(2000, 0);
    expect(walls(doc())).toHaveLength(2);

    useDocumentStore.getState().undo();
    useDocumentStore.getState().undo();
    repairWallChain();
    expect(useWallToolStore.getState().anchor).toBeNull();
  });

  it('clicar de novo no último ponto (duplo clique) termina sem criar parede', () => {
    click(0, 0);
    click(1000, 0);
    click(1000, 0);
    expect(walls(doc())).toHaveLength(1);
    expect(useWallToolStore.getState().anchor).toBeNull();
  });

  it('camada de paredes bloqueada: avisa e não desenha', () => {
    click(0, 0);
    click(1000, 0);
    finishWallChain();
    const layerId = doc().layers.at(-1)?.id ?? '';
    useDocumentStore.setState({
      document: {
        ...doc(),
        layers: doc().layers.map((l) => (l.id === layerId ? { ...l, locked: true } : l)),
      },
    });
    click(0, 2000);
    click(1000, 2000);
    expect(walls(doc())).toHaveLength(1);
    expect(useNotificationStore.getState().notifications.at(-1)?.title).toBe(
      'A camada "Paredes" está bloqueada',
    );
  });
});
