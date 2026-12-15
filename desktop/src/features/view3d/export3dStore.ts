import { create } from 'zustand';
import { DEFAULT_EXPORT3D_OPTIONS, type Export3DOptions } from '@/domain/export/image3d';

/** Diálogo "Exportar imagem 3D": aberto/fechado e opções (lembradas durante a sessão). */
interface Export3DState {
  open: boolean;
  options: Export3DOptions;
  setOpen: (open: boolean) => void;
  setOptions: (patch: Partial<Export3DOptions>) => void;
}

export const useExport3DStore = create<Export3DState>()((set) => ({
  open: false,
  options: DEFAULT_EXPORT3D_OPTIONS,
  setOpen: (open) => {
    set({ open });
  },
  setOptions: (patch) => {
    set((s) => ({ options: { ...s.options, ...patch } }));
  },
}));

/** Bytes de uma data URL (o que o canvas devolve). */
export function dataUrlBytes(url: string): Uint8Array<ArrayBuffer> {
  const base64 = url.slice(url.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
