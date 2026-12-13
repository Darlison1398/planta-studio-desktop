import type { FileExporter } from '@/domain/ports/FileExporter';

/** No navegador (dev:web, testes e2e): download comum. */
export class BrowserFileExporter implements FileExporter {
  save(bytes: Uint8Array<ArrayBuffer>, fileName: string, format: 'png' | 'jpeg') {
    const blob = new Blob([bytes], { type: format === 'png' ? 'image/png' : 'image/jpeg' });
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
