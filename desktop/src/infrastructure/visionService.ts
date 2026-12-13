import { isTauri } from '@tauri-apps/api/core';
import type { VisionService, VisionStatus } from '@/domain/ports/VisionService';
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
}

export function createVisionService(): VisionService {
  return isTauri() ? new TauriVisionService() : new UnavailableVisionService();
}
