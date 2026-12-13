import { isTauri } from '@tauri-apps/api/core';
import type { ProjectRepository } from '@/domain/ports/ProjectRepository';
import { InMemoryProjectRepository } from './memory/InMemoryProjectRepository';
import { TauriProjectRepository } from './tauri/TauriProjectRepository';

/**
 * No app (Tauri), projetos vão para o disco. No navegador (`npm run dev:web`, testes e2e),
 * ficam em memória: a interface deve avisar pelo campo `persistent`.
 */
export function createProjectRepository(): ProjectRepository {
  return isTauri() ? new TauriProjectRepository() : new InMemoryProjectRepository();
}
