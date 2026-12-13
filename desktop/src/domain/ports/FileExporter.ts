/** Grava um arquivo exportado onde o usuário escolher (diálogo nativo ou download). */
export interface FileExporter {
  /** Devolve o nome gravado, ou null se o usuário cancelou. */
  save(
    bytes: Uint8Array<ArrayBuffer>,
    fileName: string,
    format: 'png' | 'jpeg',
  ): Promise<string | null>;
}

export class ExportError extends Error {}
