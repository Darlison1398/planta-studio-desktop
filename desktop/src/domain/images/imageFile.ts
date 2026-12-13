import type { Result } from '../result';

export type ImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

/** Limites de importação: protegem a memória (uma imagem decodificada usa largura × altura × 4 bytes). */
export const IMAGE_LIMITS = {
  maxFileBytes: 50 * 1024 * 1024,
  maxSidePx: 12_000,
  maxMegapixels: 50,
} as const;

/** Bytes iniciais necessários para reconhecer o formato. */
export const IMAGE_SIGNATURE_BYTES = 12;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

const encoder = new TextEncoder();

function ascii(text: string): number[] {
  return Array.from(encoder.encode(text));
}

/**
 * Reconhece o formato pelo conteúdo do arquivo (assinatura), e não pela extensão,
 * que pode estar errada ou ter sido trocada.
 */
export function detectImageMime(header: Uint8Array): ImageMime | null {
  if (startsWith(header, PNG_SIGNATURE)) return 'image/png';
  if (startsWith(header, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(header, ascii('RIFF')) && startsWith(header, ascii('WEBP'), 8)) {
    return 'image/webp';
  }
  return null;
}

function formatMegabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function validateImageFileSize(bytes: number): Result<number> {
  if (bytes === 0) return { ok: false, error: 'O arquivo está vazio.' };
  if (bytes > IMAGE_LIMITS.maxFileBytes) {
    return {
      ok: false,
      error: `Arquivo grande demais (${formatMegabytes(bytes)}). Limite: ${formatMegabytes(IMAGE_LIMITS.maxFileBytes)}.`,
    };
  }
  return { ok: true, value: bytes };
}

export function validateImageDimensions(
  widthPx: number,
  heightPx: number,
): Result<{ widthPx: number; heightPx: number }> {
  if (widthPx < 1 || heightPx < 1) {
    return { ok: false, error: 'A imagem não tem dimensões válidas.' };
  }
  if (widthPx > IMAGE_LIMITS.maxSidePx || heightPx > IMAGE_LIMITS.maxSidePx) {
    return {
      ok: false,
      error: `Imagem grande demais (${String(widthPx)} × ${String(heightPx)} px). Limite: ${String(IMAGE_LIMITS.maxSidePx)} px por lado.`,
    };
  }
  if ((widthPx * heightPx) / 1_000_000 > IMAGE_LIMITS.maxMegapixels) {
    return {
      ok: false,
      error: `Imagem grande demais (${String(widthPx)} × ${String(heightPx)} px). Limite: ${String(IMAGE_LIMITS.maxMegapixels)} megapixels.`,
    };
  }
  return { ok: true, value: { widthPx, heightPx } };
}
