/** Estado do serviço local de visão (docs/vision.md). */
export type VisionStatus =
  | { state: 'unavailable' } // fora do app (navegador, testes)
  | { state: 'notInstalled' }
  | { state: 'stopped' }
  | { state: 'ready'; version: string; opencv: string; /** Modelo LaMa instalado. */ lama: boolean }
  | { state: 'error'; message: string };

export interface DetectWallsParams {
  /** 0…1: maior pega traços mais claros. */
  sensitivity: number;
  /** Só paredes horizontais/verticais. */
  orthogonal: boolean;
  /** Une partes de uma parede através de vãos de porta e janela. */
  joinGaps: boolean;
  /** Faixa de espessura das paredes, em pixels da imagem (o app converte pela escala). */
  minThicknessPx?: number;
  maxThicknessPx?: number;
  /** Só esta parte da imagem, em pixels. */
  region?: { x: number; y: number; width: number; height: number };
}

/** Segmento detectado, em pixels da imagem (eixo da parede e espessura). */
export interface DetectedSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

export interface WallDetection {
  width: number;
  height: number;
  wallThicknessPx: number;
  segments: DetectedSegment[];
  elapsedMs: number;
}

/** Motor da remoção de objetos: OpenCV (rápido, sem modelo) ou LaMa (modelo opcional). */
export type InpaintEngine = 'opencv' | 'lama';

/** Pincelada sobre a imagem, em pixels dela: pontos do traço e raio do pincel. */
export interface BrushStroke {
  points: [number, number][];
  radius: number;
}

export class VisionError extends Error {}

/** Porta para o serviço de visão: no app, comandos do Rust; o frontend nunca fala com o Python. */
export interface VisionService {
  status(): Promise<VisionStatus>;
  start(): Promise<VisionStatus>;
  stop(): Promise<VisionStatus>;
  /** Detecta paredes numa imagem do projeto (o app lê os bytes). Lança VisionError. */
  detectWalls(
    projectId: string,
    assetId: string,
    params: DetectWallsParams,
  ): Promise<WallDetection>;
  /**
   * Reconstrói a área pintada de uma imagem do projeto a partir do entorno. Devolve um PNG do
   * mesmo tamanho (a original não muda). Lança VisionError.
   */
  removeObjects(
    projectId: string,
    assetId: string,
    strokes: BrushStroke[],
    engine: InpaintEngine,
  ): Promise<Uint8Array>;
}
