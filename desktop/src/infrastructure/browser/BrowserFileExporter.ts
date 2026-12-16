import { EXPORT_MIME, type ExportFileFormat, type FileExporter } from '@/domain/ports/FileExporter';

/** No navegador (dev:web, testes e2e): download comum. */
export class BrowserFileExporter implements FileExporter {
  save(bytes: Uint8Array<ArrayBuffer>, fileName: string, format: ExportFileFormat) {
    const blob = new Blob([bytes], { type: EXPORT_MIME[format] });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 10_000);
    return Promise.resolve(fileName);
  }
}
