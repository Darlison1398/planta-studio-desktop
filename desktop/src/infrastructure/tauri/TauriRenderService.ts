import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';
import { imageKind } from '@/domain/render/prompt';
import { RenderError, type RenderRequest, type RenderService } from '@/domain/ports/RenderService';

const statusSchema = z.object({ configured: z.boolean() });
const textEncoder = new TextEncoder();

/**
 * Corpo binário de render_image (ver src-tauri/src/render.rs):
 * [tamanho do JSON, u32 little-endian][JSON {prompt, model, mime}][bytes da imagem].
 */
export function encodeRenderBody(request: RenderRequest): Uint8Array<ArrayBuffer> {
  const meta = textEncoder.encode(
    JSON.stringify({ prompt: request.prompt, model: request.model, mime: request.mime }),
  );
  const body = new Uint8Array(4 + meta.length + request.image.length);
  new DataView(body.buffer).setUint32(0, meta.length, true);
  body.set(meta, 4);
  body.set(request.image, 4 + meta.length);
  return body;
}

async function call(command: string, args?: Record<string, unknown>): Promise<boolean> {
  let raw: unknown;
  try {
    raw = await invoke(command, args);
  } catch (error) {
    throw new RenderError(typeof error === 'string' ? error : 'Falha no chaveiro do sistema');
  }
  const parsed = statusSchema.safeParse(raw);
  if (!parsed.success) throw new RenderError(`Resposta inesperada do aplicativo (${command})`);
  return parsed.data.configured;
}

/** A chave e a chamada ao Google ficam no processo nativo (render.rs). */
export class TauriRenderService implements RenderService {
  readonly available = true;

  keyStatus() {
    return call('render_key_status');
  }
  async setKey(key: string) {
    await call('render_key_set', { key });
  }
  async clearKey() {
    await call('render_key_clear');
  }
  async render(request: RenderRequest) {
    let raw: unknown;
    try {
      raw = await invoke('render_image', encodeRenderBody(request));
    } catch (error) {
      throw new RenderError(typeof error === 'string' ? error : 'Falha ao gerar a imagem');
    }
    if (!(raw instanceof ArrayBuffer) || !imageKind(new Uint8Array(raw))) {
      throw new RenderError('Resposta inesperada do aplicativo (render)');
    }
    return new Uint8Array(raw);
  }
}
