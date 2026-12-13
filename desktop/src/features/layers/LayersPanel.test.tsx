import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { imageImported } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import { createImageElement } from '@/domain/model/elements';
import { createId } from '@/domain/model/primitives';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { layerRows, renderUi } from '@/test/render';
import { LayersPanel } from './LayersPanel';

const initialDoc = useDocumentStore.getState();
const initialSel = useSelectionStore.getState();
const doc = () => useDocumentStore.getState();

function importImage(name: string) {
  const layer = createLayer(name);
  const image = createImageElement({
    layerId: layer.id,
    assetId: createId(),
    name,
    center: { x: 0, y: 0 },
    widthMm: 1000,
    heightMm: 1000,
  });
  act(() => {
    doc().execute(imageImported(layer, image));
  });
  return { layer, image };
}

const rowNames = () => layerRows().map((row) => row.getAttribute('aria-label'));
const lastLabel = () => doc().past.at(-1)?.label;

describe('LayersPanel', () => {
  beforeEach(() => {
    useDocumentStore.setState(initialDoc, true);
    useSelectionStore.setState(initialSel, true);
  });

  it('lista as camadas do topo para o fundo, com os elementos de cada uma', () => {
    renderUi(<LayersPanel />);
    importImage('a.png');
    importImage('b.png');
    expect(rowNames()).toEqual(['Camada b.png', 'Camada a.png', 'Camada Camada 1']);
    expect(
      within(screen.getByRole('list', { name: 'Elementos da camada a.png' })).getByRole('button'),
    ).toHaveTextContent('a.png');
  });

  it('oculta e bloqueia pelo histórico', async () => {
    renderUi(<LayersPanel />);
    const { layer } = importImage('a.png');

    await userEvent.click(screen.getByRole('button', { name: 'Ocultar camada a.png' }));
    expect(doc().document.layers[1]?.visible).toBe(false);
    expect(lastLabel()).toBe('Ocultar camada a.png');

    await userEvent.click(screen.getByRole('button', { name: 'Bloquear camada a.png' }));
    expect(doc().document.layers.find((l) => l.id === layer.id)?.locked).toBe(true);
    expect(lastLabel()).toBe('Bloquear camada a.png');
  });

  it('sobe, desce e apaga camadas; a última não pode ser apagada', async () => {
    renderUi(<LayersPanel />);
    importImage('a.png');

    await userEvent.click(screen.getByRole('button', { name: 'Descer camada a.png' }));
    expect(rowNames()).toEqual(['Camada Camada 1', 'Camada a.png']);
    expect(screen.getByRole('button', { name: 'Descer camada a.png' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Apagar camada a.png' }));
    expect(rowNames()).toEqual(['Camada Camada 1']);
    expect(screen.getByRole('button', { name: 'Apagar camada Camada 1' })).toBeDisabled();
  });

  it('renomeia com duplo clique; Esc cancela; nome vazio é recusado', async () => {
    renderUi(<LayersPanel />);
    importImage('a.png');

    // O nome aparece na camada e no elemento; o primeiro é o da camada.
    await userEvent.dblClick(screen.getAllByRole('button', { name: 'a.png' })[0] as HTMLElement);
    const input = screen.getByRole('textbox', { name: 'Novo nome da camada a.png' });
    await userEvent.clear(input);
    await userEvent.type(input, '{Enter}');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(input, 'Referência{Enter}');
    expect(rowNames()[0]).toBe('Camada Referência');
    expect(lastLabel()).toBe('Renomear camada a.png');

    await userEvent.dblClick(screen.getByRole('button', { name: 'Referência' }));
    // (o elemento continua "a.png": renomear a camada não renomeia o elemento)
    await userEvent.type(screen.getByRole('textbox'), 'xyz{Escape}');
    expect(rowNames()[0]).toBe('Camada Referência');
  });

  it('clique na camada ou no elemento seleciona; camada bloqueada não seleciona', async () => {
    renderUi(<LayersPanel />);
    const { image } = importImage('a.png');

    await userEvent.click(screen.getByRole('button', { name: 'a.png', pressed: false }));
    expect(useSelectionStore.getState().selectedIds).toEqual([image.id]);
    expect(
      within(screen.getByRole('list', { name: 'Elementos da camada a.png' })).getByRole('button'),
    ).toHaveAttribute('aria-pressed', 'true');

    act(() => {
      useSelectionStore.getState().clear();
    });
    await userEvent.click(screen.getByRole('button', { name: 'Bloquear camada a.png' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'a.png' })[0] as HTMLElement);
    expect(useSelectionStore.getState().selectedIds).toEqual([]);
  });
});
