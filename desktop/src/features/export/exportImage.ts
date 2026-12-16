import { exportFileName } from '@/domain/export/layout';
import { ExportError, type ExportFileFormat, type FileExporter } from '@/domain/ports/FileExporter';
import { createFileExporter } from '@/infrastructure/fileExporter';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { useExport3DStore } from '@/features/view3d/export3dStore';
import { useUiStore } from '@/stores/uiStore';
import { useExportStore } from './exportStore';
import { NothingToExportError, renderPlan } from './renderPlan';

let exporter: FileExporter | null = null;

/** Substituível nos testes. */
export function setFileExporter(next: FileExporter | null) {
  exporter = next;
}

/** Abre a exportação da vista que está na tela: a planta ou a vista 3D (docs/3d.md). */
export function openExportDialog() {
  if (useUiStore.getState().view === '3d') useExport3DStore.getState().setOpen(true);
  else useExportStore.getState().setOpen(true);
}

export function pixelSize(widthPx: number, heightPx: number): string {
  return `${String(widthPx)} × ${String(heightPx)} px`;
}

/**
 * Grava a imagem pelo exportador (diálogo "Salvar como") e avisa com nome e tamanho.
 * True se gravou; false se o usuário cancelou. Erros sobem para quem chamou.
 */
export async function saveImage(
  bytes: Uint8Array<ArrayBuffer>,
  fileName: string,
  format: ExportFileFormat,
  /** Descrição no aviso de sucesso, depois do nome (ex.: "4000 × 2880 px"). */
  detail: string,
): Promise<boolean> {
  exporter ??= createFileExporter();
  const saved = await exporter.save(bytes, fileName, format);
  if (saved === null) return false;
  useNotificationStore.getState().notify({
    kind: 'success',
    title: format === 'pdf' ? 'PDF exportado' : 'Imagem exportada',
    description: `${saved} · ${detail}`,
  });
  return true;
}

/** Gera a imagem com as opções do diálogo e pede ao app para gravar. True se gravou. */
export async function exportPlanImage(): Promise<boolean> {
  const { options } = useExportStore.getState();
  const doc = useDocumentStore.getState().document;
  const name = useProjectStore.getState().project?.name ?? 'planta';
  const { notify } = useNotificationStore.getState();
  try {
    const { bytes, widthPx, heightPx } = await renderPlan(doc, options);
    return await saveImage(
      bytes,
      exportFileName(name, options.format),
      options.format,
      pixelSize(widthPx, heightPx),
    );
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
