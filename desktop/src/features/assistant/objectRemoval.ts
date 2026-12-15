import { create } from 'zustand';
import { imageObjectsRemoved, imageOriginalRestored } from '@/domain/commands/commands';
import { IMAGE_LIMITS } from '@/domain/images/imageFile';
import type { ImageElement } from '@/domain/model/elements';
import { createId, type Id, type Point } from '@/domain/model/primitives';
import { elementLabel } from '@/domain/model/queries';
import { VisionError, type InpaintEngine } from '@/domain/ports/VisionService';
import {
  extendStroke,
  MAX_STROKE_POINTS,
  MAX_STROKES,
  strokesInImagePixels,
  type DocumentStroke,
} from '@/domain/vision/brush';
import { projectServices } from '@/features/projects/services';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { onVisionServiceChange, useVisionStore, vision } from './visionStore';
import { cancelRegionPick, detectionTarget, useWallDetection } from './wallDetection';

/*
 * Remover objetos de uma imagem (docs/vision.md, tarefa 6.1): o usuário pinta a área sobre a
 * imagem; o serviço reconstrói o fundo e devolve uma imagem nova, guardada no projeto. A imagem
 * do desenho passa a usar o arquivo novo num comando (Ctrl+Z volta); a original fica guardada.
 */

export const DEFAULT_BRUSH_MM = 200;
export const BRUSH_LIMITS_MM = { min: 10, max: 5000 } as const;

interface ObjectRemovalState {
  /** Pintando sobre o desenho. */
  brushing: boolean;
  radiusMm: number;
  documentId: Id | null;
  strokes: DocumentStroke[];
  /** Traço em andamento (botão apertado). */
  drawing: DocumentStroke | null;
  removing: boolean;
  /** Motor escolhido; null = o melhor disponível (LaMa se instalado). */
  engine: InpaintEngine | null;
}

export const useObjectRemoval = create<ObjectRemovalState>()(() => ({
  brushing: false,
  radiusMm: DEFAULT_BRUSH_MM,
  documentId: null,
  strokes: [],
  drawing: null,
  removing: false,
  engine: null,
}));

onVisionServiceChange(() => {
  stopBrush();
  clearStrokes();
});

// Escolher a região da detecção e pintar usam o mesmo arrasto: um desliga o outro.
useWallDetection.subscribe((s, before) => {
  if (s.pickingRegion && !before.pickingRegion) stopBrush();
});

function notifyError(title: string, description?: string) {
  useNotificationStore.getState().notify({ kind: 'error', title, description });
}

/** Muda o tamanho do pincel (raio); devolve a mensagem de erro, ou null. */
export function setBrushRadius(radiusMm: number): string | null {
  const { min, max } = BRUSH_LIMITS_MM;
  if (radiusMm < min || radiusMm > max) return 'Use um pincel entre 1 cm e 5 m.';
  useObjectRemoval.setState({ radiusMm });
  return null;
}

/** O LaMa está instalado no serviço em execução? */
export function lamaAvailable(): boolean {
  const status = useVisionStore.getState().status;
  return status?.state === 'ready' && status.lama;
}

/** Motor que vai ser usado: o escolhido, se disponível; senão o melhor disponível. */
export function effectiveEngine(
  state: ObjectRemovalState = useObjectRemoval.getState(),
): InpaintEngine {
  if (!lamaAvailable()) return 'opencv';
  return state.engine ?? 'lama';
}

export function setEngine(engine: InpaintEngine) {
  useObjectRemoval.setState({ engine });
}

export function startBrush() {
  cancelRegionPick();
  useObjectRemoval.setState({ brushing: true });
}

export function stopBrush() {
  useObjectRemoval.setState({ brushing: false, drawing: null });
}

/** Pinceladas valendo para a imagem a editar no documento aberto. */
export function currentStrokes(
  state: ObjectRemovalState = useObjectRemoval.getState(),
): DocumentStroke[] {
  const target = detectionTarget();
  if (!target || state.documentId !== useDocumentStore.getState().document.id) return [];
  return state.strokes.filter((s) => s.imageId === target.id);
}

export function beginStroke(p: Point) {
  const target = detectionTarget();
  if (!target) return;
  const { radiusMm, strokes, documentId } = useObjectRemoval.getState();
  const docId = useDocumentStore.getState().document.id;
  if (strokes.length >= MAX_STROKES) {
    notifyError('Pinceladas demais', 'Remova a área pintada antes de continuar.');
    return;
  }
  useObjectRemoval.setState({
    // Pinceladas de outro projeto não valem mais.
    strokes: documentId === docId ? strokes : [],
    documentId: docId,
    drawing: { imageId: target.id, points: [p], radiusMm },
  });
}

export function continueStroke(p: Point) {
  const { drawing, strokes } = useObjectRemoval.getState();
  if (!drawing) return;
  const total = strokes.reduce((n, s) => n + s.points.length, drawing.points.length);
  if (total >= MAX_STROKE_POINTS) return;
  const points = extendStroke(drawing.points, p, drawing.radiusMm);
  if (points.length !== drawing.points.length) {
    useObjectRemoval.setState({ drawing: { ...drawing, points } });
  }
}

export function endStroke() {
  const { drawing } = useObjectRemoval.getState();
  if (!drawing) return;
  useObjectRemoval.setState((s) => ({ drawing: null, strokes: [...s.strokes, drawing] }));
}

export function undoStroke() {
  const target = detectionTarget();
  useObjectRemoval.setState((s) => {
    const i = s.strokes.map((x) => x.imageId).lastIndexOf(target?.id ?? '');
    return i < 0 ? s : { strokes: s.strokes.filter((_, j) => j !== i) };
  });
}

export function clearStrokes() {
  useObjectRemoval.setState({ strokes: [], drawing: null, documentId: null });
}

function fileNameFor(image: ImageElement, original: string): string {
  const stem = (image.name ?? original).replace(/\.[^.]+$/, '').replace(/ \(sem objetos\)$/, '');
  return `${stem.slice(0, 80)} (sem objetos).png`;
}

/** Envia as pinceladas da imagem ao serviço e troca a imagem pelo resultado (um Ctrl+Z). */
export async function removeObjects(): Promise<void> {
  const image = detectionTarget();
  const project = useProjectStore.getState().project;
  if (!image || !project) {
    notifyError('Selecione uma imagem', 'Clique na planta importada antes de pintar.');
    return;
  }
  const asset = useAssetStore.getState().images[image.assetId];
  if (!asset) {
    notifyError('Arquivo da imagem indisponível nesta sessão');
    return;
  }
  const size = { width: asset.widthPx, height: asset.heightPx };
  const strokes = strokesInImagePixels(image, size, currentStrokes());
  if (!strokes) {
    notifyError('Pinte sobre a imagem', 'Nenhuma pincelada encosta na imagem.');
    return;
  }
  useObjectRemoval.setState({ removing: true });
  try {
    const engine = effectiveEngine();
    const bytes = await vision().removeObjects(project.id, image.assetId, strokes, engine);
    if (bytes.length > IMAGE_LIMITS.maxFileBytes) {
      throw new VisionError('A imagem resultante passou de 50 MB');
    }
    const { repository, decode } = projectServices();
    const fileName = fileNameFor(image, asset.fileName);
    const info = await repository.importAsset({
      projectId: project.id,
      assetId: createId(),
      fileName,
      widthPx: asset.widthPx,
      heightPx: asset.heightPx,
      bytes,
    });
    const decoded = await decode(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    if (decoded.naturalWidth !== asset.widthPx || decoded.naturalHeight !== asset.heightPx) {
      throw new VisionError('O serviço devolveu uma imagem de outro tamanho');
    }
    useAssetStore.getState().registerImage({
      id: info.id,
      fileName: info.fileName,
      mime: 'image/png',
      sizeBytes: info.sizeBytes,
      widthPx: asset.widthPx,
      heightPx: asset.heightPx,
      image: decoded,
    });
    // O projeto ou a imagem podem ter mudado enquanto o serviço trabalhava.
    const { document, execute } = useDocumentStore.getState();
    if (useProjectStore.getState().project?.id !== project.id || !(image.id in document.elements)) {
      return;
    }
    execute(imageObjectsRemoved(image.id, info.id, elementLabel(image)));
    useObjectRemoval.setState((s) => ({
      strokes: s.strokes.filter((x) => x.imageId !== image.id),
    }));
    useNotificationStore.getState().notify({
      kind: 'success',
      title: 'Objetos removidos',
      description: `${engine === 'lama' ? 'Com o LaMa' : 'Com o OpenCV'}. A original continua guardada. Ctrl+Z desfaz.`,
    });
  } catch (error) {
    if (error instanceof VisionError) notifyError('Não foi possível remover', error.message);
    else if (error instanceof Error)
      notifyError('Não foi possível guardar o resultado', error.message);
    else throw error;
  } finally {
    useObjectRemoval.setState({ removing: false });
  }
}

/** Volta a imagem selecionada ao arquivo importado (as remoções somem; Ctrl+Z traz de volta). */
export function restoreOriginal() {
  const image = detectionTarget();
  if (!image?.originalAssetId) return;
  if (!useAssetStore.getState().images[image.originalAssetId]) {
    notifyError('Arquivo original indisponível nesta sessão');
    return;
  }
  useDocumentStore.getState().execute(imageOriginalRestored(image.id, elementLabel(image)));
}
