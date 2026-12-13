import type { ProjectRepository } from '@/domain/ports/ProjectRepository';
import { decodeWithImageElement, type ImageDecoder } from '@/features/image-import/readImageFile';
import { createProjectRepository } from '@/infrastructure/projectRepository';

/** Dependências externas das ações de projeto. Substituíveis nos testes. */
export interface ProjectServices {
  repository: ProjectRepository;
  decode: ImageDecoder;
}

let services: ProjectServices | null = null;

export function projectServices(): ProjectServices {
  services ??= { repository: createProjectRepository(), decode: decodeWithImageElement };
  return services;
}

export function setProjectServices(next: ProjectServices | null) {
  services = next;
}
