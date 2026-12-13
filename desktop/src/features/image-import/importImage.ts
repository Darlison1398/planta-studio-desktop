import { imageImported } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import { createImageElement } from '@/domain/model/elements';
import { createId } from '@/domain/model/primitives';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useViewportStore } from '@/stores/viewportStore';
import { decodeWithImageElement, readImageFile, type ImageDecoder } from './readImageFile';

/**
 * Escala provisória de imagens importadas: 1 px = 1 cm (uma imagem de 1500 px vira 15 m).
 * A medida real é definida pela calibração de escala (tarefa 4.5).
 */
export const DEFAULT_MM_PER_PIXEL = 10;

const MAX_LAYER_NAME = 100;

/**
 * Importa uma imagem para o documento: valida, registra o asset, cria uma camada
 * própria no topo com a imagem centralizada na vista e enquadra o resultado.
 * A imagem original nunca é alterada.
 */
export async function importImage(file: File, decode: ImageDecoder = decodeWithImageElement) {
  const { notify } = useNotificationStore.getState();
  const result = await readImageFile(file, decode);
  if (!result.ok) {
    notify({
      kind: 'error',
      title: `Não foi possível importar "${file.name}"`,
      description: result.error,
    });
    return;
  }

  const read = result.value;
  const assetId = createId();
  useAssetStore.getState().registerImage({ id: assetId, ...read });

  const viewport = useViewportStore.getState();
  const center = viewport.visibleCenter();
  const widthMm = read.widthPx * DEFAULT_MM_PER_PIXEL;
  const heightMm = read.heightPx * DEFAULT_MM_PER_PIXEL;

  const layer = createLayer(read.fileName.slice(0, MAX_LAYER_NAME));
  const element = createImageElement({
    layerId: layer.id,
    assetId,
    name: read.fileName,
    center,
    widthMm,
    heightMm,
  });
  useDocumentStore.getState().execute(imageImported(layer, element));
  viewport.fitRect({
    x: center.x - widthMm / 2,
    y: center.y - heightMm / 2,
    width: widthMm,
    height: heightMm,
  });

  notify({
    kind: 'success',
    title: `"${read.fileName}" importada`,
    description: `${String(read.widthPx)} × ${String(read.heightPx)} px. Escala provisória: 1 px = 1 cm.`,
  });
}
