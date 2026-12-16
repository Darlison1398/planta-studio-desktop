import { describe, expect, it } from 'vitest';
import { encodeRenderBody } from './TauriRenderService';

describe('corpo de render_image', () => {
  it('[tamanho do JSON][JSON][imagem], como o render.rs lê', () => {
    const image = new Uint8Array([0xff, 0xd8, 0xff, 1]);
    const body = encodeRenderBody({ image, mime: 'image/jpeg', prompt: 'sofá', model: 'm' });
    const len = new DataView(body.buffer).getUint32(0, true);
    const meta: unknown = JSON.parse(new TextDecoder().decode(body.subarray(4, 4 + len)));
    expect(meta).toEqual({ prompt: 'sofá', model: 'm', mime: 'image/jpeg' });
    expect([...body.subarray(4 + len)]).toEqual([...image]);
  });
});
