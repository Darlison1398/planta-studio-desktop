import type { ViewMode } from '../model/views';

/*
 * Render realista (docs/render.md): o pedido em texto que vai junto com a imagem da vista 3D.
 * Fica visível (e editável no campo "Detalhes") antes de cada envio.
 */

export type RenderStyle = 'modern' | 'cozy' | 'nordic' | 'industrial' | 'none';

export const RENDER_STYLES: Record<RenderStyle, { label: string; text: string | null }> = {
  modern: {
    label: 'Moderno claro',
    text: 'moderno e claro, com piso de madeira clara, móveis contemporâneos e decoração discreta',
  },
  cozy: {
    label: 'Aconchegante',
    text: 'aconchegante, com tons quentes, madeira, tecidos macios, tapetes e plantas',
  },
  nordic: {
    label: 'Escandinavo',
    text: 'escandinavo minimalista, com branco, madeira clara, linho e poucos objetos',
  },
  industrial: {
    label: 'Industrial',
    text: 'industrial, com cimento queimado, metal preto, couro e luminárias pendentes',
  },
  none: { label: 'Só os detalhes', text: null },
};

/** Modelo padrão do Google Gemini que edita imagens (o nome pode ser trocado no diálogo). */
export const DEFAULT_RENDER_MODEL = 'gemini-2.5-flash-image';
/** Lado maior (px) da imagem enviada. */
export const RENDER_INPUT_PX = 1280;
export const MAX_DETAILS_CHARS = 1000;

export function buildRenderPrompt(mode: ViewMode, style: RenderStyle, details: string): string {
  const scene =
    mode === 'walk'
      ? 'Esta imagem é uma vista interna de um modelo 3D simples de uma casa.'
      : 'Esta imagem é uma maquete 3D simples de uma casa, vista de cima, sem telhado.';
  const goal =
    mode === 'walk'
      ? 'Transforme-a numa fotografia realista de interiores.'
      : 'Transforme-a numa maquete arquitetônica realista, como uma foto de cima, sem telhado.';
  const keep =
    'Mantenha exatamente o mesmo enquadramento e a mesma câmera, as paredes, portas, janelas e ' +
    'móveis nas mesmas posições, tamanhos e proporções. Não acrescente nem remova paredes, portas ' +
    'ou janelas.';
  const styleText = RENDER_STYLES[style].text;
  const parts = [scene, goal, keep, 'Materiais realistas e iluminação natural suave.'];
  if (styleText) parts.push(`Estilo: ${styleText}.`);
  const extra = details.trim().slice(0, MAX_DETAILS_CHARS);
  if (extra) parts.push(`Detalhes: ${extra}`);
  return parts.join(' ');
}

/** Formato da imagem pelos primeiros bytes (o que o provedor devolveu). */
export function imageKind(bytes: Uint8Array): 'png' | 'jpeg' | 'webp' | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (
    String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}
