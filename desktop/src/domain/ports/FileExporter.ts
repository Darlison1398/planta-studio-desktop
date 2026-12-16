export type ExportFileFormat = 'png' | 'jpeg' | 'pdf';

export const EXPORT_MIME: Record<ExportFileFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  pdf: 'application/pdf',
};

/** Grava um arquivo exportado onde o usuário escolher (diálogo nativo ou download). */
export interface FileExporter {
  /** Devolve o nome gravado, ou null se o usuário cancelou. */
  save(
    bytes: Uint8Array<ArrayBuffer>,
    fileName: string,
    format: ExportFileFormat,
  ): Promise<string | null>;
}

export class ExportError extends Error {}
