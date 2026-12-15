import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { imageImported } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import { createImageElement } from '@/domain/model/elements';
import { createId } from '@/domain/model/primitives';
import { useDocumentStore } from '@/stores/documentStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import { layerRows } from '@/test/render';
import { EditorScreen } from './EditorScreen';

// O Konva precisa de <canvas> real, que o jsdom não tem. O canvas é testado
// pelas funções puras de viewport/grade; aqui verificamos a tela ao redor dele.
vi.mock('./canvas/EditorCanvas', () => ({ EditorCanvas: () => null }));

const initialUiState = useUiStore.getState();
const initialViewportState = useViewportStore.getState();
const initialDocumentState = useDocumentStore.getState();

function importLayer(name: string) {
  const layer = createLayer(name);
  const image = createImageElement({
    layerId: layer.id,
    assetId: createId(),
    name,
    center: { x: 0, y: 0 },
    widthMm: 1000,
    heightMm: 1000,
  });
  useDocumentStore.getState().execute(imageImported(layer, image));
}

function renderEditor() {
  return render(
    <Tooltip.Provider>
      <EditorScreen />
    </Tooltip.Provider>,
  );
}

describe('EditorScreen', () => {
  beforeEach(() => {
    useUiStore.setState(initialUiState, true);
    useViewportStore.setState(initialViewportState, true);
    useDocumentStore.setState(initialDocumentState, true);
    useViewportStore.getState().setSize({ width: 800, height: 600 });
  });

  it('mostra as regiões principais do editor', () => {
    renderEditor();
    expect(screen.getByRole('navigation', { name: 'Ferramentas' })).toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Área de desenho' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Projeto' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Camadas' })).toBeInTheDocument();
    expect(layerRows().map((row) => row.getAttribute('aria-label'))).toEqual(['Camada Camada 1']);
  });

  it('oculta e mostra o painel lateral pelo botão da barra superior', async () => {
    const user = userEvent.setup();
    renderEditor();

    await user.click(screen.getByRole('button', { name: 'Ocultar painel lateral' }));
    expect(screen.queryByRole('complementary', { name: 'Painel lateral' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mostrar painel lateral' }));
    expect(screen.getByRole('complementary', { name: 'Painel lateral' })).toBeInTheDocument();
  });

  it('o botão da barra superior troca a planta pela vista 3D e volta', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Vista 3D (Ctrl+3)' }));
    // O jsdom não tem WebGL: a vista mostra o aviso em vez de quebrar.
    expect(screen.getByRole('status')).toHaveTextContent('não ofereceu WebGL');
    // O zoom da barra de status é da planta: some no 3D.
    expect(screen.queryByRole('button', { name: '100%' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Voltar à planta (Ctrl+3)' }));
    expect(useUiStore.getState().view).toBe('2d');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '100%' })).toBeInTheDocument();
  });

  it('controla o zoom pela barra de status', async () => {
    const user = userEvent.setup();
    renderEditor();

    expect(screen.getByRole('button', { name: '100%' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Aumentar zoom' }));
    expect(screen.getByRole('button', { name: '125%' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Diminuir zoom' }));
    await user.click(screen.getByRole('button', { name: 'Diminuir zoom' }));
    expect(screen.getByRole('button', { name: '80%' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '80%' }));
    expect(screen.getByRole('button', { name: '100%' })).toBeInTheDocument();
  });

  it('desfaz e refaz pelos botões, mostrando a operação no rótulo', async () => {
    const user = userEvent.setup();
    renderEditor();
    expect(screen.getByRole('button', { name: 'Nada para desfazer' })).toBeDisabled();

    act(() => {
      importLayer('planta.png');
    });
    expect(layerRows()).toHaveLength(2);

    await user.click(
      screen.getByRole('button', { name: 'Desfazer: Importar planta.png (Ctrl+Z)' }),
    );
    expect(layerRows()).toHaveLength(1);

    await user.click(
      screen.getByRole('button', { name: 'Refazer: Importar planta.png (Ctrl+Shift+Z)' }),
    );
    expect(layerRows()).toHaveLength(2);
  });

  it('desfaz e refaz pelo teclado, exceto dentro de campos de texto', async () => {
    const user = userEvent.setup();
    renderEditor();
    act(() => {
      importLayer('planta.png');
    });

    await user.keyboard('{Control>}z{/Control}');
    expect(layerRows()).toHaveLength(1);
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(layerRows()).toHaveLength(2);
    await user.keyboard('{Control>}z{/Control}');
    await user.keyboard('{Control>}y{/Control}');
    expect(layerRows()).toHaveLength(2);

    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    await user.keyboard('{Control>}z{/Control}');
    expect(layerRows()).toHaveLength(2);
    input.remove();
  });
});
