import { create } from 'zustand';
import { DEFAULT_EXPORT_OPTIONS, type ExportOptions } from '@/domain/export/layout';

/** Diálogo de exportação: aberto/fechado e as opções (lembradas durante a sessão). */
interface ExportState {
  open: boolean;
  options: ExportOptions;
  setOpen: (open: boolean) => void;
  setOptions: (patch: Partial<ExportOptions>) => void;
}

export const useExportStore = create<ExportState>()((set) => ({
  open: false,
  options: DEFAULT_EXPORT_OPTIONS,
  setOpen: (open) => {
    set({ open });
  },
  setOptions: (patch) => {
    set((s) => ({ options: { ...s.options, ...patch } }));
  },
}));
