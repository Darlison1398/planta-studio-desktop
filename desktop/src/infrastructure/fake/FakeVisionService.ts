import type { VisionService, VisionStatus, WallDetection } from '@/domain/ports/VisionService';

/** Chave do localStorage que liga o serviço falso (só no navegador, em desenvolvimento). */
export const FAKE_VISION_KEY = 'planta.fakeVision';

/**
 * Serviço de visão falso para os testes e2e (o navegador não tem o serviço Python). A detecção
 * devolve paredes fixas pensadas para a planta de teste (e2e/fixtures/planta.png, 600 × 400 px):
 * o contorno com 50 px de margem e uma parede interna em x = 300.
 */
export class FakeVisionService implements VisionService {
  private current: VisionStatus = { state: 'stopped' };

  status() {
    return Promise.resolve(this.current);
  }
  start() {
    this.current = { state: 'ready', version: 'falso', opencv: '—' };
    return Promise.resolve(this.current);
  }
  stop() {
    this.current = { state: 'stopped' };
    return Promise.resolve(this.current);
  }
  detectWalls(): Promise<WallDetection> {
    const t = 12;
    return Promise.resolve({
      width: 600,
      height: 400,
      wallThicknessPx: t,
      segments: [
        { x1: 50, y1: 50, x2: 550, y2: 50, thickness: t },
        { x1: 550, y1: 50, x2: 550, y2: 350, thickness: t },
        { x1: 550, y1: 350, x2: 50, y2: 350, thickness: t },
        { x1: 50, y1: 350, x2: 50, y2: 50, thickness: t },
        { x1: 300, y1: 50, x2: 300, y2: 350, thickness: 8 },
      ],
      elapsedMs: 1,
    });
  }
}
