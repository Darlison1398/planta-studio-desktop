import {
  IMAGE_SIGNATURE_BYTES,
  detectImageMime,
  validateImageDimensions,
  validateImageFileSize,
  type ImageMime,
} from '@/domain/images/imageFile';
import type { Result } from '@/domain/result';

export interface ReadImage {
  fileName: string;
  mime: ImageMime;
  sizeBytes: number;
  widthPx: number;
  heightPx: number;
  image: HTMLImageElement;
}

/** Decodifica o arquivo numa imagem do navegador. Injetável para testes. */
export type ImageDecoder = (file: Blob) => Promise<HTMLImageElement>;

export const decodeWithImageElement: ImageDecoder = async (file) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    return image;
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
};

/**
 * Lê e valida um arquivo de imagem escolhido pelo usuário:
 * tamanho do arquivo → formato real (assinatura) → decodificação → dimensões.
 */
export async function readImageFile(
  file: File,
  decode: ImageDecoder = decodeWithImageElement,
): Promise<Result<ReadImage>> {
  const size = validateImageFileSize(file.size);
  if (!size.ok) return size;

  const header = new Uint8Array(await file.slice(0, IMAGE_SIGNATURE_BYTES).arrayBuffer());
  const mime = detectImageMime(header);
  if (!mime) {
    return { ok: false, error: 'Formato não suportado. Use PNG, JPG ou WEBP.' };
  }

  let image: HTMLImageElement;
  try {
    image = await decode(file);
  } catch {
    return { ok: false, error: 'Não foi possível ler a imagem. O arquivo pode estar corrompido.' };
  }

  const dimensions = validateImageDimensions(image.naturalWidth, image.naturalHeight);
  if (!dimensions.ok) {
    if (image.src.startsWith('blob:')) URL.revokeObjectURL(image.src);
    return dimensions;
  }

  return {
    ok: true,
    value: { fileName: file.name, mime, sizeBytes: file.size, ...dimensions.value, image },
  };
}
