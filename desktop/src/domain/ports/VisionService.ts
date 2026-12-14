/** Estado do serviço local de visão (docs/vision.md). */
export type VisionStatus =
  | { state: 'unavailable' } // fora do app (navegador, testes)
  | { state: 'notInstalled' }
  | { state: 'stopped' }
  | { state: 'ready'; version: string; opencv: string }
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
}
