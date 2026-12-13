import { isTauri } from '@tauri-apps/api/core';
import { VisionError, type VisionService, type VisionStatus } from '@/domain/ports/VisionService';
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
}

export function createVisionService(): VisionService {
  return isTauri() ? new TauriVisionService() : new UnavailableVisionService();
}
