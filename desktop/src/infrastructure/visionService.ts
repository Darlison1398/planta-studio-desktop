import { isTauri } from '@tauri-apps/api/core';
import { VisionError, type VisionService, type VisionStatus } from '@/domain/ports/VisionService';
import { FAKE_VISION_KEY, FakeVisionService } from './fake/FakeVisionService';
import { TauriVisionService } from './tauri/TauriVisionService';

const unavailable: VisionStatus = { state: 'unavailable' };

/** Fora do app (navegador, e2e): o serviço não existe. */
class UnavailableVisionService implements VisionService {
  status() {
    return Promise.resolve(unavailable);
  }
  start() {
    return Promise.resolve(unavailable);
  }
  stop() {
    return Promise.resolve(unavailable);
  }
  detectWalls(): Promise<never> {
    return Promise.reject(new VisionError('O assistente de visão funciona só no aplicativo'));
  }
  removeObjects(): Promise<never> {
    return Promise.reject(new VisionError('O assistente de visão funciona só no aplicativo'));
  }
}

export function createVisionService(): VisionService {
  if (isTauri()) return new TauriVisionService();
  // Testes e2e: serviço falso, só em desenvolvimento e só se pedido explicitamente.
  if (import.meta.env.DEV && localStorage.getItem(FAKE_VISION_KEY) === '1') {
    return new FakeVisionService();
  }
  return new UnavailableVisionService();
}
