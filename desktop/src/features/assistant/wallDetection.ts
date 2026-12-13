import { create } from 'zustand';
import { detectedWallsAccepted } from '@/domain/commands/commands';
import { createLayer } from '@/domain/model/document';
import type { ImageElement } from '@/domain/model/elements';
import type { Id } from '@/domain/model/primitives';
import { elementLabel } from '@/domain/model/queries';
import { VisionError, type DetectWallsParams } from '@/domain/ports/VisionService';
import { suggestionsFromSegments, type WallSuggestion } from '@/domain/vision/detectedWalls';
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

interface WallDetectionState {
  params: DetectWallsParams;
  detecting: boolean;
  /** Documento e imagem de onde vieram as sugestões. */
  documentId: Id | null;
  imageId: Id | null;
  suggestions: WallSuggestion[];
}

export const useWallDetection = create<WallDetectionState>()(() => ({
  params: DEFAULT_DETECT_PARAMS,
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
  const { params } = useWallDetection.getState();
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
