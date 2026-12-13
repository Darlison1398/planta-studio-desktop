import { invoke } from '@tauri-apps/api/core';
import { z } from 'zod';
import type { VisionService, VisionStatus } from '@/domain/ports/VisionService';

const text = z.string().max(2000);
const statusSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('notInstalled') }),
  z.object({ state: z.literal('stopped') }),
  z.object({ state: z.literal('ready'), version: text, opencv: text }),
  z.object({ state: z.literal('error'), message: text }),
]);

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
}
