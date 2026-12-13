import { create } from 'zustand';
import type { VisionService, VisionStatus } from '@/domain/ports/VisionService';
import { createVisionService } from '@/infrastructure/visionService';

interface VisionState {
  status: VisionStatus | null;
  /** Iniciando ou parando (espera a resposta do app). */
  busy: boolean;
}

export const useVisionStore = create<VisionState>()(() => ({ status: null, busy: false }));

let service: VisionService | null = null;

/** Substituível nos testes. */
export function setVisionService(next: VisionService | null) {
  service = next;
  useVisionStore.setState({ status: null, busy: false });
  onServiceChange?.();
}

let onServiceChange: (() => void) | null = null;
/** Quem guarda resultados do serviço anterior (a revisão de paredes) os descarta. */
export function onVisionServiceChange(listener: () => void) {
  onServiceChange = listener;
}

export function vision(): VisionService {
  service ??= createVisionService();
  return service;
}

async function run(action: (s: VisionService) => Promise<VisionStatus>) {
  useVisionStore.setState({ busy: true });
  try {
    useVisionStore.setState({ status: await action(vision()) });
  } finally {
    useVisionStore.setState({ busy: false });
  }
}

export const refreshVision = () => run((s) => s.status());
export const startVision = () => run((s) => s.start());
export const stopVision = () => run((s) => s.stop());
