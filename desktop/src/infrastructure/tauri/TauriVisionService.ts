import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';
import {
  VisionError,
  type BrushStroke,
  type DetectWallsParams,
  type InpaintEngine,
  type VisionService,
  type VisionStatus,
  type WallDetection,
} from '@/domain/ports/VisionService';

const text = z.string().max(2000);
const statusSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('notInstalled') }),
  z.object({ state: z.literal('stopped') }),
  z.object({ state: z.literal('ready'), version: text, opencv: text, lama: z.boolean() }),
  z.object({ state: z.literal('error'), message: text }),
]);

const coord = z.number();
export const detectionSchema = z.object({
  width: z.number().int().positive().max(100_000),
  height: z.number().int().positive().max(100_000),
  wallThicknessPx: z.number().nonnegative(),
  segments: z
    .array(
      z.object({ x1: coord, y1: coord, x2: coord, y2: coord, thickness: z.number().positive() }),
    )
    .max(5000),
  elapsedMs: z.number().int().nonnegative(),
});

async function call(command: string): Promise<VisionStatus> {
  try {
    const parsed = statusSchema.safeParse(await invoke(command));
    return parsed.success
      ? parsed.data
      : { state: 'error', message: `Resposta inesperada do aplicativo (${command})` };
  } catch (error) {
    return { state: 'error', message: typeof error === 'string' ? error : 'Falha inesperada' };
  }
}

/** Serviço de visão pelos comandos vision_* do processo nativo (src-tauri/src/vision.rs). */
export class TauriVisionService implements VisionService {
  status() {
    return call('vision_status');
  }
  start() {
    return call('vision_start');
  }
  stop() {
    return call('vision_stop');
  }
  async detectWalls(
    projectId: string,
    assetId: string,
    params: DetectWallsParams,
  ): Promise<WallDetection> {
    let raw: unknown;
    try {
      raw = await invoke('vision_detect_walls', { projectId, assetId, params });
    } catch (error) {
      throw new VisionError(typeof error === 'string' ? error : 'Falha ao detectar paredes');
    }
    const parsed = detectionSchema.safeParse(raw);
    if (!parsed.success) throw new VisionError('Resposta inesperada do aplicativo (detecção)');
    return parsed.data;
  }
  async removeObjects(
    projectId: string,
    assetId: string,
    strokes: BrushStroke[],
    engine: InpaintEngine,
  ): Promise<Uint8Array> {
    let raw: unknown;
    try {
      raw = await invoke('vision_remove_objects', { projectId, assetId, strokes, engine });
    } catch (error) {
      throw new VisionError(typeof error === 'string' ? error : 'Falha ao remover objetos');
    }
    if (!(raw instanceof ArrayBuffer) || !isPng(new Uint8Array(raw))) {
      throw new VisionError('Resposta inesperada do aplicativo (remover objetos)');
    }
    return new Uint8Array(raw);
  }
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function isPng(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((b, i) => bytes[i] === b);
}
