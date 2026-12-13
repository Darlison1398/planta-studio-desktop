import { exportFileName } from '@/domain/export/layout';
import { ExportError, type FileExporter } from '@/domain/ports/FileExporter';
import { createFileExporter } from '@/infrastructure/fileExporter';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { useExportStore } from './exportStore';
import { NothingToExportError, renderPlan } from './renderPlan';

let exporter: FileExporter | null = null;

/** Substituível nos testes. */
export function setFileExporter(next: FileExporter | null) {
  exporter = next;
}

export function openExportDialog() {
  useExportStore.getState().setOpen(true);
}

/** Gera a imagem com as opções do diálogo e pede ao app para gravar. True se gravou. */
export async function exportPlanImage(): Promise<boolean> {
  const { options } = useExportStore.getState();
  const doc = useDocumentStore.getState().document;
  const name = useProjectStore.getState().project?.name ?? 'planta';
  const { notify } = useNotificationStore.getState();
  try {
    const { bytes, widthPx, heightPx } = await renderPlan(doc, options);
    exporter ??= createFileExporter();
    const saved = await exporter.save(bytes, exportFileName(name, options.format), options.format);
    if (saved === null) return false;
    notify({
      kind: 'success',
      title: 'Imagem exportada',
      description: `${saved} · ${String(widthPx)} × ${String(heightPx)} px`,
    });
    return true;
  } catch (error) {
    if (!(
      error instanceof ExportError ||
      error instanceof NothingToExportError ||
      error instanceof Error
    )) {
      throw error;
    }
    notify({ kind: 'error', title: 'Não foi possível exportar', description: error.message });
    return false;
  }
}
