import { RenderError, type RenderRequest, type RenderService } from '@/domain/ports/RenderService';

/** Chave do localStorage que liga o serviço falso (só no navegador, em desenvolvimento). */
export const FAKE_RENDER_KEY = 'planta.fakeRender';

/**
 * Render falso para os testes e2e (o navegador não tem chaveiro nem o processo nativo). A chave
 * fica na memória; o "render" devolve a imagem enviada em tons de sépia, do mesmo tamanho, para
 * o e2e ver que algo voltou. Pedido com "ERRO" devolve um erro como o do Google.
 */
export class FakeRenderService implements RenderService {
  readonly available = true;
  private key: string | null = null;
  /** Último pedido recebido (o e2e confere o que foi enviado). */
  static last: { prompt: string; model: string; bytes: number } | null = null;

  keyStatus() {
    return Promise.resolve(this.key !== null);
  }
  setKey(key: string) {
    if (key.trim().length < 10) return Promise.reject(new RenderError('Chave inválida'));
    this.key = key.trim();
    return Promise.resolve();
  }
  clearKey() {
    this.key = null;
    return Promise.resolve();
  }
  async render(request: RenderRequest) {
    if (!this.key) throw new RenderError('Nenhuma chave da API salva.');
    FakeRenderService.last = {
      prompt: request.prompt,
      model: request.model,
      bytes: request.image.length,
    };
    (window as unknown as { __lastRender?: unknown }).__lastRender = FakeRenderService.last;
    if (request.prompt.includes('ERRO')) {
      throw new RenderError('Limite de uso da API atingido (cota). Tente mais tarde.');
    }
    const bitmap = await createImageBitmap(new Blob([request.image], { type: request.mime }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new RenderError('Sem canvas');
    ctx.filter = 'sepia(1)';
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/png');
    });
    if (!blob) throw new RenderError('Falha no render falso');
    return new Uint8Array(await blob.arrayBuffer());
  }
}
