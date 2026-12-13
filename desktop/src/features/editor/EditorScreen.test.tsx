import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '@/stores/uiStore';
import { EditorScreen } from './EditorScreen';

const initialUiState = useUiStore.getState();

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
  });

  it('mostra as regiões principais do editor', () => {
    renderEditor();
    expect(screen.getByRole('navigation', { name: 'Ferramentas' })).toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Área de desenho' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Propriedades' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Camadas' })).toBeInTheDocument();
  });

  it('oculta e mostra o painel lateral pelo botão da barra superior', async () => {
    const user = userEvent.setup();
    renderEditor();

    await user.click(screen.getByRole('button', { name: 'Ocultar painel lateral' }));
    expect(screen.queryByRole('complementary', { name: 'Painel lateral' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mostrar painel lateral' }));
    expect(screen.getByRole('complementary', { name: 'Painel lateral' })).toBeInTheDocument();
  });
});
