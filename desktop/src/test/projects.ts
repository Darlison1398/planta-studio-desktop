import type { ImageDecoder } from '@/features/image-import/readImageFile';
import { setProjectServices } from '@/features/projects/services';
import { InMemoryProjectRepository } from '@/infrastructure/memory/InMemoryProjectRepository';
import { fakeClock } from '@/infrastructure/projectRepositoryContract';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';

export const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];

export function pngFile(name = 'planta.png', extra = 0): File {
  return new File([new Uint8Array([...PNG_HEADER, extra])], name);
}

/** Decodificador falso: toda imagem tem 1500 × 1000 px. */
export const fakeDecoder: ImageDecoder = () => {
  const image = new Image();
  Object.defineProperty(image, 'naturalWidth', { value: 1500 });
  Object.defineProperty(image, 'naturalHeight', { value: 1000 });
  return Promise.resolve(image);
};

const initial = {
  asset: useAssetStore.getState(),
  document: useDocumentStore.getState(),
  notification: useNotificationStore.getState(),
  project: useProjectStore.getState(),
  selection: useSelectionStore.getState(),
  viewport: useViewportStore.getState(),
};

/**
 * Estado limpo + repositório em memória (relógio determinístico) + decodificador falso.
 * Chamar no beforeEach; devolve o repositório para inspeção.
 */
export function resetWithMemoryProjects(decode: ImageDecoder = fakeDecoder) {
  useAssetStore.setState(initial.asset, true);
  useDocumentStore.setState(initial.document, true);
  useNotificationStore.setState(initial.notification, true);
  useProjectStore.setState(initial.project, true);
  useSelectionStore.setState(initial.selection, true);
  useViewportStore.setState(initial.viewport, true);
  useViewportStore.getState().setSize({ width: 1000, height: 800 });
  const repository = new InMemoryProjectRepository(fakeClock());
  setProjectServices({ repository, decode });
  return repository;
}
