import { create } from 'zustand';
import { DEFAULT_SHEET_OPTIONS, type SheetOptions } from '@/domain/export/sheet';

/** Diálogo "Exportar PDF": aberto/fechado e opções (lembradas durante a sessão). */
interface SheetState {
  open: boolean;
  options: SheetOptions;
  setOpen: (open: boolean) => void;
  setOptions: (patch: Partial<SheetOptions>) => void;
}

export const useSheetStore = create<SheetState>()((set) => ({
  open: false,
  options: DEFAULT_SHEET_OPTIONS,
  setOpen: (open) => {
    set({ open });
  },
  setOptions: (patch) => {
    set((s) => ({ options: { ...s.options, ...patch } }));
  },
}));

export function openSheetDialog() {
  useSheetStore.getState().setOpen(true);
}
