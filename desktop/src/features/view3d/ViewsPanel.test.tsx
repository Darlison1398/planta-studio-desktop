import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDocumentStore } from '@/stores/documentStore';
import { renderUi } from '@/test/render';
import type { CameraView } from './viewer';
import { ViewsPanel } from './ViewsPanel';

const initial = useDocumentStore.getState();
const camera: CameraView = {
  mode: 'walk',
  position: { x: 100, y: 200, z: 1600 },
  target: { x: 100, y: -800, z: 1600 },
};

describe('ViewsPanel', () => {
  beforeEach(() => {
    useDocumentStore.setState(initial, true);
  });

  it('salva a câmera atual, vai até ela, renomeia e apaga — tudo desfazível', async () => {
    const onGo = vi.fn();
    renderUi(<ViewsPanel current={() => camera} onGo={onGo} />);
    expect(screen.getByText('Nenhuma vista salva.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Salvar vista atual' }));
    const row = screen.getByRole('listitem', { name: 'Vista Vista 1' });
    expect(useDocumentStore.getState().document.views[0]).toMatchObject({
      name: 'Vista 1',
      ...camera,
    });

    await userEvent.click(within(row).getByRole('button', { name: 'Vista 1' }));
    expect(onGo).toHaveBeenCalledWith(expect.objectContaining({ name: 'Vista 1', mode: 'walk' }));

    await userEvent.click(within(row).getByRole('button', { name: 'Renomear Vista 1' }));
    const input = screen.getByRole('textbox', { name: 'Novo nome da vista Vista 1' });
    await userEvent.clear(input);
    await userEvent.type(input, 'Cozinha{Enter}');
    expect(screen.getByRole('listitem', { name: 'Vista Cozinha' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Apagar Cozinha' }));
    expect(useDocumentStore.getState().document.views).toEqual([]);
    act(() => {
      useDocumentStore.getState().undo();
    });
    expect(screen.getByRole('listitem', { name: 'Vista Cozinha' })).toBeInTheDocument();
  });
});
