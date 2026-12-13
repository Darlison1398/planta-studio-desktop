import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import { EditorScreen } from './EditorScreen';

// O Konva precisa de <canvas> real, que o jsdom não tem. O canvas é testado
// pelas funções puras de viewport/grade; aqui verificamos a tela ao redor dele.
vi.mock('./canvas/EditorCanvas', () => ({ EditorCanvas: () => null }));

const initialUiState = useUiStore.getState();
const initialViewportState = useViewportStore.getState();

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
    useViewportStore.getState().setSize({ width: 800, height: 600 });
  });

  it('mostra as regiões principais do editor', () => {
    renderEditor();
    expect(screen.getByRole('navigation', { name: 'Ferramentas' })).toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Área de desenho' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Propriedades' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Camadas' })).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent('Camada 1');
  });

  it('oculta e mostra o painel lateral pelo botão da barra superior', async () => {
    const user = userEvent.setup();
    renderEditor();

    await user.click(screen.getByRole('button', { name: 'Ocultar painel lateral' }));
    expect(screen.queryByRole('complementary', { name: 'Painel lateral' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mostrar painel lateral' }));
    expect(screen.getByRole('complementary', { name: 'Painel lateral' })).toBeInTheDocument();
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
});
