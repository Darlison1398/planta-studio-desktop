import { create } from 'zustand';
import { detectedWallsAccepted } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import type { ImageElement } from '@/domain/model/elements';
import type { Id, Point } from '@/domain/model/primitives';
import { elementLabel } from '@/domain/model/queries';
import { VisionError, type DetectWallsParams } from '@/domain/ports/VisionService';
import {
  looseSuggestions,
  mmPerPixel,
  regionInImagePixels,
  suggestionsFromSegments,
  type WallSuggestion,
} from '@/domain/vision/detectedWalls';
import { WallError, wallLayerId } from '@/domain/walls/operations';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { getSelection } from '../editor/selection/useSelection';
import { startCalibration } from '../editor/tools/calibrate/calibrateTool';
import { onVisionServiceChange, vision } from './visionStore';

/*
 * Detectar paredes numa imagem e revisar as sugestões (docs/vision.md, tarefa 5.3).
 * As sugestões ficam aqui (fora do documento) até serem aceitas: aí viram paredes num comando.
 */

export const DEFAULT_DETECT_PARAMS: DetectWallsParams = {
  sensitivity: 0.5,
  orthogonal: true,
  joinGaps: true,
};

/** Espessura plausível das paredes (mm): vira pixels pela escala da imagem. */
export const DEFAULT_WALL_RANGE_MM = { minMm: 80, maxMm: 300 } as const;
export const WALL_RANGE_LIMITS_MM = { min: 20, max: 1000 } as const;

/** Retângulo do desenho (mm) escolhido sobre uma imagem. */
export interface DetectionRegion {
  imageId: Id;
  a: Point;
  b: Point;
}

interface WallDetectionState {
  params: DetectWallsParams;
  wallRangeMm: { minMm: number; maxMm: number };
  region: DetectionRegion | null;
  /** Arrastando o retângulo da região no canvas. */
  pickingRegion: boolean;
  detecting: boolean;
  /** Documento e imagem de onde vieram as sugestões. */
  documentId: Id | null;
  imageId: Id | null;
  suggestions: WallSuggestion[];
}

export const useWallDetection = create<WallDetectionState>()(() => ({
  params: DEFAULT_DETECT_PARAMS,
  wallRangeMm: { ...DEFAULT_WALL_RANGE_MM },
  region: null,
  pickingRegion: false,
  detecting: false,
  documentId: null,
  imageId: null,
  suggestions: [],
}));

onVisionServiceChange(() => {
  discardAllSuggestions();
});

function notifyError(title: string, description?: string) {
  useNotificationStore.getState().notify({ kind: 'error', title, description });
}

export function setDetectParams(patch: Partial<DetectWallsParams>) {
  useWallDetection.setState((s) => ({ params: { ...s.params, ...patch } }));
}

/** Muda a faixa de espessura; devolve a mensagem de erro, ou null. */
export function setWallRange(patch: Partial<{ minMm: number; maxMm: number }>): string | null {
  const next = { ...useWallDetection.getState().wallRangeMm, ...patch };
  const { min, max } = WALL_RANGE_LIMITS_MM;
  if (next.minMm < min || next.maxMm > max) return 'Use valores entre 2 cm e 1 m.';
  if (next.minMm > next.maxMm) return 'A mínima passa da máxima.';
  useWallDetection.setState({ wallRangeMm: next });
  return null;
}

export function startRegionPick() {
  useWallDetection.setState({ pickingRegion: true });
}

export function cancelRegionPick() {
  useWallDetection.setState({ pickingRegion: false });
}

/** Fim do arrasto: guarda a região para a imagem a analisar. */
export function finishRegionPick(a: Point, b: Point) {
  const image = detectionTarget();
  useWallDetection.setState({ pickingRegion: false });
  if (!image) return;
  if (Math.abs(b.x - a.x) < 1 || Math.abs(b.y - a.y) < 1) return;
  useWallDetection.setState({ region: { imageId: image.id, a, b } });
}

export function clearRegion() {
  useWallDetection.setState({ region: null });
}

/** A região vale para a imagem a analisar (e o documento aberto)? */
export function currentRegion(state: WallDetectionState = useWallDetection.getState()) {
  const target = detectionTarget();
  return state.region && target && state.region.imageId === target.id ? state.region : null;
}

/** A imagem a analisar: a selecionada, ou a única do desenho. */
export function detectionTarget(): ImageElement | null {
  const { elements } = useDocumentStore.getState().document;
  const selection = getSelection();
  const selected = selection.length === 1 && selection[0] ? elements[selection[0]] : undefined;
  if (selected?.type === 'image') return selected;
  const images = Object.values(elements).filter((e) => e.type === 'image');
  return images.length === 1 ? (images[0] ?? null) : null;
}

/** Sugestões válidas para o documento aberto (somem se a imagem foi apagada ou o projeto mudou). */
export function currentSuggestions(state: WallDetectionState = useWallDetection.getState()) {
  const doc = useDocumentStore.getState().document;
  if (state.documentId !== doc.id || !state.imageId || !(state.imageId in doc.elements)) {
    return [];
  }
  return state.suggestions;
}

export async function detectWalls(): Promise<void> {
  const image = detectionTarget();
  if (!image) {
    notifyError('Selecione uma imagem', 'Clique na planta importada antes de detectar paredes.');
    return;
  }
  if (!image.calibrated) {
    useNotificationStore.getState().notify({
      kind: 'error',
      title: 'Calibre a escala da imagem antes',
      description: 'Sem a escala, as paredes sairiam com medidas erradas.',
      action: {
        label: 'Calibrar escala…',
        run: () => {
          startCalibration(image.id);
        },
      },
    });
    return;
  }
  const asset = useAssetStore.getState().images[image.assetId];
  const project = useProjectStore.getState().project;
  if (!asset || !project) {
    notifyError('Arquivo da imagem indisponível nesta sessão');
    return;
  }
  const { params: base, wallRangeMm } = useWallDetection.getState();
  const sizePx = { width: asset.widthPx, height: asset.heightPx };
  const mmPerPx = mmPerPixel(image, sizePx);
  const params: DetectWallsParams = {
    ...base,
    minThicknessPx: wallRangeMm.minMm / mmPerPx,
    maxThicknessPx: wallRangeMm.maxMm / mmPerPx,
  };
  const region = currentRegion();
  if (region) {
    const px = regionInImagePixels(image, sizePx, region.a, region.b);
    if (!px) {
      notifyError(
        'A região escolhida não cobre a imagem',
        'Escolha a região de novo, sobre a planta.',
      );
      return;
    }
    params.region = px;
  }
  if (params.maxThicknessPx !== undefined && params.maxThicknessPx < 2) {
    notifyError(
      'A imagem tem resolução baixa demais para essa escala',
      'As paredes teriam menos de 2 pixels de espessura.',
    );
    return;
  }
  useWallDetection.setState({ detecting: true });
  try {
    const result = await vision().detectWalls(project.id, image.assetId, params);
    if (result.width !== asset.widthPx || result.height !== asset.heightPx) {
      throw new VisionError('O serviço leu a imagem com outro tamanho');
    }
    // A imagem pode ter mudado enquanto o serviço trabalhava: usa a geometria atual.
    const now = useDocumentStore.getState().document.elements[image.id];
    if (now?.type !== 'image') return;
    const suggestions = suggestionsFromSegments(
      now,
      { width: asset.widthPx, height: asset.heightPx },
      result.segments,
    );
    useWallDetection.setState({
      documentId: useDocumentStore.getState().document.id,
      imageId: image.id,
      suggestions,
    });
    if (suggestions.length === 0) {
      notifyError(
        'Nenhuma parede encontrada',
        'Tente aumentar a sensibilidade ou use uma imagem mais nítida.',
      );
    }
  } catch (error) {
    if (error instanceof VisionError)
      notifyError('Não foi possível detectar paredes', error.message);
    else throw error;
  } finally {
    useWallDetection.setState({ detecting: false });
  }
}

export function discardSuggestion(id: Id) {
  useWallDetection.setState((s) => ({ suggestions: s.suggestions.filter((x) => x.id !== id) }));
}

/** Descarta as sugestões soltas (sem encostar em outra parede); devolve quantas. */
export function discardLooseSuggestions(): number {
  const loose = new Set(
    looseSuggestions(useDocumentStore.getState().document, currentSuggestions()),
  );
  if (loose.size === 0) return 0;
  useWallDetection.setState((s) => ({
    suggestions: s.suggestions.filter((x) => !loose.has(x.id)),
  }));
  useNotificationStore.getState().notify({
    kind: 'success',
    title:
      loose.size === 1
        ? '1 sugestão solta descartada'
        : `${String(loose.size)} sugestões soltas descartadas`,
  });
  return loose.size;
}

export function discardAllSuggestions() {
  useWallDetection.setState({ suggestions: [], imageId: null, documentId: null });
}

/** Cria as paredes de todas as sugestões restantes (um Ctrl+Z). */
export function acceptAllSuggestions() {
  const suggestions = currentSuggestions();
  if (suggestions.length === 0) return;
  const { document, execute } = useDocumentStore.getState();
  const id = wallLayerId(document);
  const layer = id ? document.layers.find((l) => l.id === id) : null;
  if (layer && (layer.locked || !layer.visible)) {
    notifyError(
      `A camada "${layer.name}" está ${layer.locked ? 'bloqueada' : 'oculta'}`,
      'Libere a camada no painel Camadas para criar as paredes.',
    );
    return;
  }
  const imageId = useWallDetection.getState().imageId;
  const image = imageId ? document.elements[imageId] : undefined;
  try {
    execute(detectedWallsAccepted(id ?? createLayer('Paredes'), suggestions));
  } catch (error) {
    if (error instanceof WallError) {
      notifyError('Não foi possível criar as paredes', error.message);
      return;
    }
    throw error;
  }
  discardAllSuggestions();
  useNotificationStore.getState().notify({
    kind: 'success',
    title: 'Paredes criadas',
    description: `A partir de ${image ? elementLabel(image) : 'imagem'}. Ctrl+Z desfaz tudo de uma vez.`,
  });
}
