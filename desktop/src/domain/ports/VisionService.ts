/** Estado do serviço local de visão (docs/vision.md). */
export type VisionStatus =
  | { state: 'unavailable' } // fora do app (navegador, testes)
  | { state: 'notInstalled' }
  | { state: 'stopped' }
  | { state: 'ready'; version: string; opencv: string }
  | { state: 'error'; message: string };

/** Porta para o serviço de visão: no app, comandos do Rust; o frontend nunca fala com o Python. */
export interface VisionService {
  status(): Promise<VisionStatus>;
  start(): Promise<VisionStatus>;
  stop(): Promise<VisionStatus>;
}
