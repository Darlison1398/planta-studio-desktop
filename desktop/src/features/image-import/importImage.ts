import { imageImported } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import { createImageElement } from '@/domain/model/elements';
import { createId } from '@/domain/model/primitives';
import { createProject, saveProject } from '@/features/projects/projectActions';
import { projectServices } from '@/features/projects/services';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { useViewportStore } from '@/stores/viewportStore';
import { readImageFile, type ReadImage } from './readImageFile';

/**
 * Escala provisória de imagens importadas: 1 px = 1 cm (uma imagem de 1500 px vira 15 m).
 * A medida real é definida pela calibração de escala (tarefa 4.5).
 */
export const DEFAULT_MM_PER_PIXEL = 10;

const MAX_LAYER_NAME = 100;

async function readOrNotify(file: File): Promise<ReadImage | null> {
  const result = await readImageFile(file, projectServices().decode);
  if (result.ok) return result.value;
  useNotificationStore.getState().notify({
    kind: 'error',
    title: `Não foi possível importar "${file.name}"`,
    description: result.error,
  });
  return null;
}

/**
 * Importa uma imagem para o projeto aberto: valida, guarda o arquivo original no repositório,
 * cria uma camada própria no topo com a imagem centralizada na vista e enquadra o resultado.
 * A imagem original nunca é alterada.
 */
export async function importImage(file: File): Promise<boolean> {
  const read = await readOrNotify(file);
  return read ? addImage(file, read) : false;
}

/** Cria um projeto com o nome do arquivo e a imagem dentro, já salvo. */
export async function createProjectFromImage(file: File): Promise<boolean> {
  const read = await readOrNotify(file);
  if (!read) return false;
  const name = file.name.replace(/\.[^.]+$/, '').trim() || 'Planta';
  if (!(await createProject(name))) return false;
  return (await addImage(file, read)) && saveProject('manual');
}

async function addImage(file: File, read: ReadImage): Promise<boolean> {
  const { notify } = useNotificationStore.getState();
  const project = useProjectStore.getState().project;
  if (!project) {
    notify({ kind: 'error', title: 'Abra um projeto antes de importar imagens' });
    return false;
  }

  let assetId: string;
  try {
    const info = await projectServices().repository.importAsset({
      projectId: project.id,
      assetId: createId(),
      fileName: read.fileName,
      widthPx: read.widthPx,
      heightPx: read.heightPx,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    // Se o mesmo arquivo já estava no projeto, vale o id do existente.
    assetId = info.id;
  } catch (error) {
    if (read.image.src.startsWith('blob:')) URL.revokeObjectURL(read.image.src);
    notify({
      kind: 'error',
      title: `Não foi possível guardar "${read.fileName}"`,
      description: error instanceof Error ? error.message : undefined,
    });
    return false;
  }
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
    description: `${String(read.widthPx)} × ${String(read.heightPx)} px. Escala provisória: 1 px = 1 cm — use Calibrar escala no painel.`,
  });
  return true;
}
