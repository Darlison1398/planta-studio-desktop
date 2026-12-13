import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/app/App';
import { settingsChanged } from '@/domain/commands/commands';
import type { InMemoryProjectRepository } from '@/infrastructure/memory/InMemoryProjectRepository';
import { useDocumentStore } from '@/stores/documentStore';
import { useProjectStore } from '@/stores/projectStore';
import { resetWithMemoryProjects } from '@/test/projects';

// O Konva precisa de <canvas> real (testado no e2e).
vi.mock('@/features/editor/canvas/EditorCanvas', () => ({ EditorCanvas: () => null }));

let repo: InMemoryProjectRepository;
const user = userEvent.setup();

async function createViaDialog(name: string) {
  await user.click(await screen.findByRole('button', { name: 'Novo projeto' }));
  const dialog = await screen.findByRole('dialog', { name: 'Novo projeto' });
  const input = within(dialog).getByRole('textbox', { name: 'Nome do projeto' });
  await user.clear(input);
  await user.type(input, `${name}{Enter}`);
  await screen.findByRole('main', { name: 'Área de desenho' });
}

const projectRow = (name: string) =>
  within(screen.getByRole('list', { name: 'Projetos salvos' })).getByRole('listitem', { name });

describe('tela inicial e projetos', () => {
  beforeEach(() => {
    repo = resetWithMemoryProjects();
    render(<App />);
  });

  it('sem projetos, mostra o estado vazio e o aviso do modo navegador', async () => {
    expect(await screen.findByText(/Nenhum projeto ainda/)).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('Modo navegador');
  });

  it('cria pela janela, salva com Ctrl+S e volta para a lista', async () => {
    await createViaDialog('Casa da praia');
    expect(screen.getByText('Casa da praia')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Sem alterações');

    act(() => {
      useDocumentStore.getState().execute(settingsChanged({ gridMm: 250 }, 'grade'));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Alterações não salvas');
    await user.keyboard('{Control>}s{/Control}');
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Salvo às/);
    });

    await user.click(screen.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }));
    expect(await screen.findByRole('listitem', { name: 'Casa da praia' })).toBeInTheDocument();
    const id = (await repo.listProjects())[0]?.id ?? '';
    expect((await repo.listRevisions(id)).length).toBe(2);
  });

  it('nome inválido mostra erro e não cria', async () => {
    await user.click(await screen.findByRole('button', { name: 'Novo projeto' }));
    const input = screen.getByRole('textbox', { name: 'Nome do projeto' });
    await user.clear(input);
    await user.type(input, '   {Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('O nome precisa ter de 1 a 200');
    expect(await repo.listProjects()).toEqual([]);
  });

  it('abre, renomeia e exclui com confirmação', async () => {
    await createViaDialog('Casa');
    await user.click(screen.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }));

    await user.click(
      within(await screen.findByRole('listitem', { name: 'Casa' })).getByRole('button', {
        name: 'Renomear Casa',
      }),
    );
    const input = screen.getByRole('textbox', { name: 'Nome do projeto' });
    await user.clear(input);
    await user.type(input, 'Sobrado{Enter}');
    expect(await screen.findByRole('listitem', { name: 'Sobrado' })).toBeInTheDocument();

    await user.click(
      within(projectRow('Sobrado')).getByRole('button', { name: 'Excluir Sobrado' }),
    );
    const confirm = screen.getByRole('alertdialog', { name: 'Excluir “Sobrado”?' });
    await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
    expect(projectRow('Sobrado')).toBeInTheDocument();

    await user.click(
      within(projectRow('Sobrado')).getByRole('button', { name: 'Excluir Sobrado' }),
    );
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText(/Nenhum projeto ainda/)).toBeInTheDocument();
  });

  it('clicar no projeto abre o editor', async () => {
    await createViaDialog('Casa');
    await user.click(screen.getByRole('button', { name: 'Voltar aos projetos (salva antes)' }));
    await user.click(await screen.findByRole('button', { name: /^Casa/ }));
    await screen.findByRole('main', { name: 'Área de desenho' });
    expect(useProjectStore.getState().project?.name).toBe('Casa');
  });
});
