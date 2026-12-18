import {
  VisionError,
  type BrushStroke,
  type DetectWallsParams,
  type InpaintEngine,
  type VisionService,
  type VisionStatus,
  type WallDetection,
} from '@/domain/ports/VisionService';

/** Chave do localStorage que liga o serviço falso (só no navegador, em desenvolvimento). */
export const FAKE_VISION_KEY = 'planta.fakeVision';
/** Com '1', o serviço falso diz que o LaMa está instalado. */
export const FAKE_LAMA_KEY = 'planta.fakeVision.lama';
/** Com '1', a detecção também devolve dois traços soltos (como móveis lidos como parede). */
export const FAKE_LOOSE_KEY = 'planta.fakeVision.loose';

/**
 * Serviço de visão falso para os testes e2e (o navegador não tem o serviço Python). A detecção
 * devolve paredes fixas pensadas para a planta de teste (e2e/fixtures/planta.png, 600 × 400 px):
 * o contorno com 50 px de margem e uma parede interna em x = 300. Como o serviço real, respeita a
 * região (só segmentos inteiros dentro dela) e a faixa de espessura. Remover objetos devolve a
 * imagem de teste em branco com a área pintada (do mesmo tamanho), para o e2e ver a troca; o
 * LaMa só "está instalado" com FAKE_LAMA_KEY.
 */
export class FakeVisionService implements VisionService {
  private current: VisionStatus = { state: 'stopped' };

  status() {
    return Promise.resolve(this.current);
  }
  start() {
    const lama = localStorage.getItem(FAKE_LAMA_KEY) === '1';
    this.current = { state: 'ready', version: 'falso', opencv: '—', lama };
    return Promise.resolve(this.current);
  }
  stop() {
    this.current = { state: 'stopped' };
    return Promise.resolve(this.current);
  }
  detectWalls(_project: string, _asset: string, params: DetectWallsParams): Promise<WallDetection> {
    const t = 12;
    const { region: r, minThicknessPx: lo = 0, maxThicknessPx: hi = Infinity } = params;
    const inside = (x: number, y: number) =>
      !r || (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
    return Promise.resolve({
      width: 600,
      height: 400,
      wallThicknessPx: t,
      segments: [
        { x1: 50, y1: 50, x2: 550, y2: 50, thickness: t },
        { x1: 550, y1: 50, x2: 550, y2: 350, thickness: t },
        { x1: 550, y1: 350, x2: 50, y2: 350, thickness: t },
        { x1: 50, y1: 350, x2: 50, y2: 50, thickness: t },
        { x1: 300, y1: 50, x2: 300, y2: 350, thickness: 8 },
        ...(localStorage.getItem(FAKE_LOOSE_KEY) === '1'
          ? [
              { x1: 120, y1: 200, x2: 200, y2: 200, thickness: t },
              { x1: 420, y1: 150, x2: 420, y2: 250, thickness: t },
            ]
          : []),
      ].filter(
        (s) => inside(s.x1, s.y1) && inside(s.x2, s.y2) && s.thickness >= lo && s.thickness <= hi,
      ),
      elapsedMs: 1,
    });
  }
  async removeObjects(
    _p: string,
    _a: string,
    strokes: BrushStroke[],
    engine: InpaintEngine,
  ): Promise<Uint8Array> {
    if (engine === 'lama' && !(this.current.state === 'ready' && this.current.lama)) {
      throw new VisionError('LaMa não instalado: rode npm run vision:setup-lama');
    }
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 600, 400);
    ctx.fillStyle = '#ffe0e0';
    for (const s of strokes) {
      for (const [x, y] of s.points) {
        ctx.beginPath();
        ctx.arc(x, y, s.radius, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/png');
    });
    if (!blob) throw new Error('Falha ao gerar a imagem');
    return new Uint8Array(await blob.arrayBuffer());
  }
}
