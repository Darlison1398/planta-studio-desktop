import { isTauri } from '@tauri-apps/api/core';
import { RenderError, type RenderService } from '@/domain/ports/RenderService';
import { FAKE_RENDER_KEY, FakeRenderService } from './fake/FakeRenderService';
import { TauriRenderService } from './tauri/TauriRenderService';

const ONLY_APP = 'O render realista funciona só no aplicativo.';

/** Fora do app (navegador): sem chaveiro e sem chamada à API. */
class UnavailableRenderService implements RenderService {
  readonly available = false;
  keyStatus() {
    return Promise.resolve(false);
  }
  setKey(): Promise<void> {
    return Promise.reject(new RenderError(ONLY_APP));
  }
  clearKey(): Promise<void> {
    return Promise.reject(new RenderError(ONLY_APP));
  }
  render(): Promise<never> {
    return Promise.reject(new RenderError(ONLY_APP));
  }
}

export function createRenderService(): RenderService {
  if (isTauri()) return new TauriRenderService();
  // Testes e2e: serviço falso, só em desenvolvimento e só se pedido explicitamente.
  if (import.meta.env.DEV && localStorage.getItem(FAKE_RENDER_KEY) === '1') {
    return new FakeRenderService();
  }
  return new UnavailableRenderService();
}
