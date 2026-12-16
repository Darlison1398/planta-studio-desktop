/**
 * Render realista por IA generativa (docs/render.md): a chave fica no chaveiro do sistema e só o
 * processo nativo a usa; a interface só sabe se ela existe.
 */
export interface RenderService {
  /** False fora do aplicativo (navegador): não há chaveiro nem chamada à API. */
  readonly available: boolean;
  /** Há uma chave salva? */
  keyStatus(): Promise<boolean>;
  setKey(key: string): Promise<void>;
  clearKey(): Promise<void>;
  /** Envia a imagem e o pedido ao provedor e devolve a imagem gerada (PNG, JPEG ou WebP). */
  render(request: RenderRequest): Promise<Uint8Array<ArrayBuffer>>;
}

export interface RenderRequest {
  image: Uint8Array<ArrayBuffer>;
  mime: 'image/jpeg' | 'image/png';
  prompt: string;
  model: string;
}

export class RenderError extends Error {}
