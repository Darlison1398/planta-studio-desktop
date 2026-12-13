import { beforeEach, describe, expect, it } from 'vitest';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useViewportStore } from '@/stores/viewportStore';
import { parseDocument } from '@/domain/model/document';
import { importImage } from './importImage';
import type { ImageDecoder } from './readImageFile';

const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const initial = {
  asset: useAssetStore.getState(),
  document: useDocumentStore.getState(),
  notification: useNotificationStore.getState(),
  viewport: useViewportStore.getState(),
};

const decoder: ImageDecoder = () => {
  const image = new Image();
  Object.defineProperty(image, 'naturalWidth', { value: 1500 });
  Object.defineProperty(image, 'naturalHeight', { value: 1000 });
  return Promise.resolve(image);
};

describe('importImage', () => {
  beforeEach(() => {
    useAssetStore.setState(initial.asset, true);
    useDocumentStore.setState(initial.document, true);
    useNotificationStore.setState(initial.notification, true);
    useViewportStore.setState(initial.viewport, true);
    useViewportStore.getState().setSize({ width: 1000, height: 800 });
  });

  it('cria camada própria com a imagem centralizada e escala provisória', async () => {
    await importImage(new File([new Uint8Array(PNG_HEADER)], 'planta.png'), decoder);

    const doc = useDocumentStore.getState().document;
    expect(parseDocument(doc).ok).toBe(true);
    expect(doc.layers.map((l) => l.name)).toEqual(['Camada 1', 'planta.png']);

    const [elementId] = doc.layers[1]?.elementIds ?? [];
    const element = elementId ? doc.elements[elementId] : undefined;
    expect(element).toMatchObject({
      type: 'image',
      widthMm: 15_000,
      heightMm: 10_000,
      transform: { x: 0, y: 0, rotationDeg: 0 },
    });
    expect(element && useAssetStore.getState().images[element.assetId]).toMatchObject({
      fileName: 'planta.png',
      widthPx: 1500,
    });
    expect(useNotificationStore.getState().notifications[0]?.kind).toBe('success');
  });

  it('enquadra a imagem importada na vista', async () => {
    await importImage(new File([new Uint8Array(PNG_HEADER)], 'planta.png'), decoder);
    // 15 m × 10 m em 1000 × 800 px com margem de 48 px: limitado pela largura.
    expect(useViewportStore.getState().viewport.scale).toBeCloseTo(904 / 15_000);
  });

  it('não altera o documento e avisa quando o arquivo é inválido', async () => {
    const before = useDocumentStore.getState().document;
    await importImage(new File([new Uint8Array([1, 2, 3])], 'texto.png'), decoder);

    expect(useDocumentStore.getState().document).toBe(before);
    expect(useNotificationStore.getState().notifications).toMatchObject([
      { kind: 'error', title: 'Não foi possível importar "texto.png"' },
    ]);
  });
});
