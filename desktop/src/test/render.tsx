import { render, screen } from '@testing-library/react';
import { Tooltip } from 'radix-ui';
import type { ReactElement } from 'react';

/** Renderiza com os providers que os componentes da interface esperam. */
export function renderUi(ui: ReactElement) {
  return render(<Tooltip.Provider>{ui}</Tooltip.Provider>);
}

/** Linhas de camada do painel (sem contar os elementos listados dentro delas). */
export function layerRows(): HTMLElement[] {
  const list = screen.getByRole('list', { name: 'Camadas do documento' });
  return [...list.children].filter((el): el is HTMLElement => el instanceof HTMLElement);
}
