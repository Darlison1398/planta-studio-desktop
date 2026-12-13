import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { imageImported } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import { createImageElement, type ImageElement } from '@/domain/model/elements';
import { createId } from '@/domain/model/primitives';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useUiStore } from '@/stores/uiStore';
import { renderUi } from '@/test/render';
import { PropertiesPanel } from './PropertiesPanel';

const initial = {
  doc: useDocumentStore.getState(),
  sel: useSelectionStore.getState(),
  ui: useUiStore.getState(),
};
const doc = () => useDocumentStore.getState();
const element = (id: string) => doc().document.elements[id] as ImageElement;

function selectNewImage(): ImageElement {
  const layer = createLayer('planta.png');
  const image = createImageElement({
    layerId: layer.id,
    assetId: createId(),
    name: 'planta.png',
    center: { x: 0, y: 0 },
    widthMm: 6000,
    heightMm: 4000,
  });
  act(() => {
    doc().execute(imageImported(layer, image));
    useSelectionStore.getState().setSelection([image.id]);
  });
  return image;
}

async function typeInto(name: string, text: string) {
  const input = screen.getByRole('textbox', { name });
  await userEvent.clear(input);
  await userEvent.type(input, `${text}{Enter}`);
}

describe('PropertiesPanel', () => {
  beforeEach(() => {
    useDocumentStore.setState(initial.doc, true);
    useSelectionStore.setState(initial.sel, true);
    useUiStore.setState(initial.ui, true);
  });

  describe('sem seleção: configurações do projeto', () => {
    it('troca a unidade, e as medidas passam a ser exibidas nela', async () => {
      renderUi(<PropertiesPanel />);
      expect(screen.getByRole('textbox', { name: 'Passo da grade' })).toHaveValue('0,10 m');
      await userEvent.click(screen.getByRole('button', { name: 'Centímetros' }));
      expect(doc().document.settings.displayUnit).toBe('cm');
      expect(screen.getByRole('textbox', { name: 'Passo da grade' })).toHaveValue('10 cm');
    });

    it('altera o passo da grade e liga/desliga o encaixe', async () => {
      renderUi(<PropertiesPanel />);
      await typeInto('Passo da grade', '5 cm');
      expect(doc().document.settings.gridMm).toBe(50);
      expect(doc().past.at(-1)?.label).toBe('Passo da grade: 0,05 m');

      await userEvent.click(screen.getByRole('checkbox'));
      expect(doc().document.settings.snapToGrid).toBe(false);
    });

    it('recusa passo fora dos limites', async () => {
      renderUi(<PropertiesPanel />);
      await typeInto('Passo da grade', '20 m');
      expect(screen.getByRole('alert')).toHaveTextContent('entre');
      expect(doc().document.settings.gridMm).toBe(100);
    });
  });

  describe('um elemento selecionado', () => {
    it('mostra posição, tamanho e escala nas unidades do projeto', () => {
      renderUi(<PropertiesPanel />);
      selectNewImage();
      expect(screen.getByRole('textbox', { name: 'Largura' })).toHaveValue('6,00 m');
      expect(screen.getByRole('textbox', { name: 'Altura' })).toHaveValue('4,00 m');
      expect(screen.getByRole('textbox', { name: 'Posição X' })).toHaveValue('0,00 m');
    });

    it('redimensiona mantendo a proporção, e sem ela quando destravada', async () => {
      renderUi(<PropertiesPanel />);
      const image = selectNewImage();

      await typeInto('Largura', '3');
      expect(element(image.id)).toMatchObject({ widthMm: 3000, heightMm: 2000 });
      expect(doc().past.at(-1)?.label).toBe('Redimensionar planta.png');

      await userEvent.click(screen.getByRole('button', { name: 'Proporção travada' }));
      await typeInto('Altura', '350 cm');
      expect(element(image.id)).toMatchObject({ widthMm: 3000, heightMm: 3500 });
    });

    it('move, gira e muda a opacidade, cada um desfazível', async () => {
      renderUi(<PropertiesPanel />);
      const image = selectNewImage();

      await typeInto('Posição X', '1,5');
      await typeInto('Rotação em graus', '-90');
      await typeInto('Opacidade em porcentagem', '40');
      expect(element(image.id).transform).toEqual({ x: 1500, y: 0, rotationDeg: 270 });
      expect(element(image.id).opacity).toBe(0.4);

      act(() => {
        doc().undo();
      });
      expect(element(image.id).opacity).toBe(1);
    });

    it('recusa valores inválidos sem alterar o documento', async () => {
      renderUi(<PropertiesPanel />);
      const image = selectNewImage();
      const historyBefore = doc().past.length;

      await typeInto('Largura', '0');
      expect(screen.getByRole('alert')).toHaveTextContent('mínimo');
      await userEvent.keyboard('{Escape}');
      await typeInto('Opacidade em porcentagem', '150');
      expect(screen.getByRole('alert')).toHaveTextContent('entre 0 e 100');

      expect(element(image.id).widthMm).toBe(6000);
      expect(doc().past).toHaveLength(historyBefore);
    });

    it('renomeia o elemento', async () => {
      renderUi(<PropertiesPanel />);
      const image = selectNewImage();
      await typeInto('Nome', 'Planta térreo');
      expect(element(image.id).name).toBe('Planta térreo');
    });
  });

  it('com vários selecionados, mostra a contagem', () => {
    renderUi(<PropertiesPanel />);
    const a = selectNewImage();
    const b = selectNewImage();
    act(() => {
      useSelectionStore.getState().setSelection([a.id, b.id]);
    });
    expect(screen.getByText(/2 elementos selecionados/)).toBeInTheDocument();
  });
});
