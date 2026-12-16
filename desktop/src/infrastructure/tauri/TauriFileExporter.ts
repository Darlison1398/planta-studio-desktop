import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';
import { ExportError, type ExportFileFormat, type FileExporter } from '@/domain/ports/FileExporter';

const resultSchema = z.object({ fileName: z.string().nullable() });
const nativeErrorSchema = z.object({ code: z.string(), message: z.string() });
const textEncoder = new TextEncoder();

/**
 * Corpo binário de export_image (ver src-tauri/src/export.rs):
 * [tamanho do JSON, u32 little-endian][JSON {fileName, format}][bytes da imagem].
 */
export function encodeExportBody(bytes: Uint8Array, fileName: string, format: ExportFileFormat) {
  const meta = textEncoder.encode(JSON.stringify({ fileName, format }));
  const body = new Uint8Array(4 + meta.length + bytes.length);
  new DataView(body.buffer).setUint32(0, meta.length, true);
  body.set(meta, 4);
  body.set(bytes, 4 + meta.length);
  return body;
}

/** O processo nativo abre o "Salvar como" e grava; o caminho não passa pelo frontend. */
export class TauriFileExporter implements FileExporter {
  async save(bytes: Uint8Array<ArrayBuffer>, fileName: string, format: ExportFileFormat) {
    let raw: unknown;
    try {
      raw = await invoke('export_image', encodeExportBody(bytes, fileName, format));
    } catch (error) {
      const parsed = nativeErrorSchema.safeParse(error);
      throw new ExportError(parsed.success ? parsed.data.message : 'Falha ao gravar o arquivo');
    }
    const parsed = resultSchema.safeParse(raw);
    if (!parsed.success) throw new ExportError('Resposta inesperada do aplicativo (export_image)');
    return parsed.data.fileName;
  }
}
