import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { VisionService, VisionStatus } from '@/domain/ports/VisionService';
import { renderUi } from '@/test/render';
import { AssistantPanel } from './AssistantPanel';
import { setVisionService } from './visionStore';

/** Serviço falso: começa em `initial`; iniciar leva a `afterStart`; parar volta a parado. */
function fakeService(initial: VisionStatus, afterStart: VisionStatus): VisionService {
  let current = initial;
  return {
    status: () => Promise.resolve(current),
    start: () => {
      current = afterStart;
      return Promise.resolve(current);
    },
    stop: () => {
      current = { state: 'stopped' };
      return Promise.resolve(current);
    },
    detectWalls: () => Promise.reject(new Error('não usado aqui')),
    removeObjects: () => Promise.reject(new Error('não usado aqui')),
  };
}

const ready: VisionStatus = { state: 'ready', version: '0.1.0', opencv: '4.10.0', lama: false };

describe('painel Assistente', () => {
  afterEach(() => {
    setVisionService(null);
  });

  it('parado → iniciar → pronto (versões) → parar', async () => {
    setVisionService(fakeService({ state: 'stopped' }, ready));
    renderUi(<AssistantPanel />);
    expect(await screen.findByText('Serviço parado')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar serviço' }));
    expect(await screen.findByText('Serviço pronto')).toBeInTheDocument();
    expect(screen.getByText('4.10.0')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Parar serviço' }));
    expect(await screen.findByText('Serviço parado')).toBeInTheDocument();
  });

  it('não instalado: mostra como instalar', async () => {
    setVisionService(fakeService({ state: 'notInstalled' }, ready));
    renderUi(<AssistantPanel />);
    expect(await screen.findByText('Serviço não instalado')).toBeInTheDocument();
    expect(screen.getByText(/npm run vision:setup/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Iniciar serviço' })).not.toBeInTheDocument();
  });

  it('erro ao iniciar aparece como alerta, com Iniciar de novo', async () => {
    const error: VisionStatus = { state: 'error', message: "No module named 'cv2'" };
    setVisionService(fakeService({ state: 'stopped' }, error));
    renderUi(<AssistantPanel />);
    await userEvent.click(await screen.findByRole('button', { name: 'Iniciar serviço' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("No module named 'cv2'");
    expect(screen.getByRole('button', { name: 'Iniciar serviço' })).toBeEnabled();
  });
});
