import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WALL_PAINTS } from '@/domain/scene3d/palettes';
import { ColorChoice } from './ColorChoice';

function setup(value?: string) {
  const onChange = vi.fn();
  render(
    <ColorChoice
      label="Cor das paredes"
      value={value}
      defaultHex="#e6e3dc"
      palette={WALL_PAINTS}
      onChange={onChange}
    />,
  );
  return onChange;
}

describe('ColorChoice', () => {
  it('sem cor: Padrão marcado; escolher uma sugestão avisa a cor', async () => {
    const onChange = setup();
    expect(screen.getByRole('radio', { name: /Padrão/ })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Areia' }));
    expect(onChange).toHaveBeenCalledWith('#dccbad');
  });

  it('com cor da paleta: ela fica marcada; Padrão volta (null); clicar na mesma não repete', async () => {
    const onChange = setup('#dccbad');
    expect(screen.getByRole('radio', { name: 'Areia' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Areia' }));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('radio', { name: /Padrão/ }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('Outra cor: só confirma no change nativo (ao fechar o seletor), em minúsculas', () => {
    const onChange = setup();
    const input = screen.getByLabelText('Outra cor…', { selector: 'input' });
    fireEvent.input(input, { target: { value: '#123ABC' } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '#123ABC' } });
    expect(onChange).toHaveBeenCalledWith('#123abc');
  });
});
