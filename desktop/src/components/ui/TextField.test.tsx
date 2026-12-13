import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LengthField } from './LengthField';
import { TextField } from './TextField';

describe('TextField', () => {
  it('confirma com Enter e não confirma duas vezes ao perder o foco', async () => {
    const onCommit = vi.fn(() => null);
    render(<TextField label="Nome" value="planta" onCommit={onCommit} />);
    const input = screen.getByRole('textbox', { name: 'Nome' });

    await userEvent.clear(input);
    await userEvent.type(input, 'térreo{Enter}');
    expect(onCommit).toHaveBeenCalledOnce();
    expect(onCommit).toHaveBeenCalledWith('térreo');
    expect(input).not.toHaveFocus();
  });

  it('Esc descarta a edição', async () => {
    const onCommit = vi.fn(() => null);
    render(<TextField label="Nome" value="planta" onCommit={onCommit} />);
    const input = screen.getByRole('textbox', { name: 'Nome' });

    await userEvent.type(input, 'xyz{Escape}');
    expect(onCommit).not.toHaveBeenCalled();
    expect(input).toHaveValue('planta');
  });

  it('não chama onCommit sem alteração', async () => {
    const onCommit = vi.fn(() => null);
    render(<TextField label="Nome" value="planta" onCommit={onCommit} />);
    await userEvent.click(screen.getByRole('textbox', { name: 'Nome' }));
    await userEvent.tab();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('mostra o erro, mantém o foco no Enter e volta ao valor ao sair', async () => {
    render(<TextField label="Nome" value="planta" onCommit={() => 'Nome inválido'} />);
    const input = screen.getByRole('textbox', { name: 'Nome' });

    await userEvent.type(input, '!{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Nome inválido');
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');

    await userEvent.tab();
    expect(input).toHaveValue('planta');
  });
});

describe('LengthField', () => {
  it('exibe na unidade do projeto e converte o que foi digitado para mm', async () => {
    const onCommit = vi.fn(() => null);
    render(<LengthField label="Largura" mm={3000} unit="m" onCommit={onCommit} />);
    const input = screen.getByRole('textbox', { name: 'Largura' });
    expect(input).toHaveValue('3,00 m');

    await userEvent.clear(input);
    await userEvent.type(input, '350 cm{Enter}');
    expect(onCommit).toHaveBeenCalledWith(3500);

    await userEvent.clear(input);
    await userEvent.type(input, '2,5{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(2500);
  });

  it('recusa texto que não é medida, sem chamar onCommit', async () => {
    const onCommit = vi.fn(() => null);
    render(<LengthField label="Largura" mm={3000} unit="m" onCommit={onCommit} />);
    const input = screen.getByRole('textbox', { name: 'Largura' });
    await userEvent.clear(input);
    await userEvent.type(input, 'três{Enter}');
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Medida inválida');
  });
});
