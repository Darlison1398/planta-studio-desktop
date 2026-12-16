import { create } from 'zustand';
import type { RenderService } from '@/domain/ports/RenderService';
import { createRenderService } from '@/infrastructure/renderService';
import type { Aspect3D } from '@/domain/export/image3d';
import { DEFAULT_RENDER_MODEL, type RenderStyle } from '@/domain/render/prompt';

export interface RenderOptions {
  /** Câmera: a atual (null) ou o id de uma vista salva. */
  viewId: string | null;
  aspect: Aspect3D;
  style: RenderStyle;
  details: string;
  model: string;
}

/** Diálogo "Render realista": aberto/fechado e opções (lembradas durante a sessão). */
interface RenderState {
  open: boolean;
  options: RenderOptions;
  setOpen: (open: boolean) => void;
  setOptions: (patch: Partial<RenderOptions>) => void;
}

export const useRenderStore = create<RenderState>()((set) => ({
  open: false,
  options: {
    viewId: null,
    aspect: '16:9',
    style: 'modern',
    details: '',
    model: DEFAULT_RENDER_MODEL,
  },
  setOpen: (open) => {
    set({ open });
  },
  setOptions: (patch) => {
    set((s) => ({ options: { ...s.options, ...patch } }));
  },
}));

let service: RenderService | null = null;

/** Substituível nos testes. */
export function setRenderService(next: RenderService | null) {
  service = next;
}

export function getRenderService(): RenderService {
  service ??= createRenderService();
  return service;
}
