import { useEffect } from 'react';
import { create } from 'zustand';
import { elementsGeometryChanged, layerLockChanged } from '@/domain/commands/commands';
import { calibrateImage } from '@/domain/images/calibration';
import type { Id, Point } from '@/domain/model/primitives';
import { elementLabel } from '@/domain/model/queries';
import { parseLength } from '@/domain/units/length';
import { WallError } from '@/domain/walls/errors';
import { isTextInput } from '@/lib/dom';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useUiStore } from '@/stores/uiStore';
import { getSelection } from '../../selection/useSelection';

/*
 * Calibrar escala (docs/images.md): com uma imagem selecionada, dois cliques em pontos de medida
 * conhecida e a distância real digitada. Shift alinha o 2º ponto; Esc cancela.
 */

interface CalibrationState {
  imageId: Id | null;
  a: Point | null;
  b: Point | null;
  shift: boolean;
}

export const useCalibrationStore = create<CalibrationState>()(() => ({
  imageId: null,
  a: null,
  b: null,
  shift: false,
}));

/** A imagem selecionada (única), se houver. */
export function selectedImageId(): Id | null {
  const selection = getSelection();
  const { elements } = useDocumentStore.getState().document;
  const id = selection.length === 1 ? selection[0] : undefined;
  return id && elements[id]?.type === 'image' ? id : null;
}

export function startCalibration(imageId = selectedImageId()) {
  if (!imageId) return;
  useCalibrationStore.setState({ imageId, a: null, b: null });
  useUiStore.getState().setTool('calibrate');
}

/** Sai da calibração, voltando a Selecionar com a imagem selecionada. */
export function endCalibration() {
  const { imageId } = useCalibrationStore.getState();
  useCalibrationStore.setState({ imageId: null, a: null, b: null });
  if (useUiStore.getState().tool === 'calibrate') useUiStore.getState().setTool('select');
  if (imageId && imageId in useDocumentStore.getState().document.elements) {
    useSelectionStore.getState().setSelection([imageId]);
  }
}

/** Segundo ponto com Shift: alinhado na horizontal ou vertical com o primeiro. */
export function alignedPoint(a: Point, p: Point, shift: boolean): Point {
  if (!shift) return p;
  return Math.abs(p.x - a.x) >= Math.abs(p.y - a.y) ? { x: p.x, y: a.y } : { x: a.x, y: p.y };
}

export function calibrationClick(p: Point, shift: boolean) {
  const { a, b } = useCalibrationStore.getState();
  if (b) return; // esperando a distância
  if (!a) {
    useCalibrationStore.setState({ a: p });
    return;
  }
  const end = alignedPoint(a, p, shift);
  if (Math.hypot(end.x - a.x, end.y - a.y) < 1) return;
  useCalibrationStore.setState({ b: end });
}

/** Aplica a distância digitada. Devolve uma mensagem de erro (para o campo) ou null. */
export function applyCalibration(text: string): string | null {
  const { imageId, a, b } = useCalibrationStore.getState();
  const { document, execute } = useDocumentStore.getState();
  const image = imageId ? document.elements[imageId] : undefined;
  if (!a || !b || image?.type !== 'image') return 'Nada para calibrar.';
  const parsed = parseLength(text, document.settings.displayUnit);
  if (!parsed.ok) return parsed.error;
  try {
    const change = calibrateImage(image, a, b, parsed.value);
    execute(elementsGeometryChanged('ImageCalibrated', [change], elementLabel(image)));
  } catch (error) {
    if (error instanceof WallError) return error.message;
    throw error;
  }
  endCalibration();
  const layer = document.layers.find((l) => l.id === image.layerId);
  useNotificationStore.getState().notify({
    kind: 'success',
    title: 'Escala calibrada',
    description: `${elementLabel(image)} agora está em escala real.`,
    ...(layer && !layer.locked
      ? {
          action: {
            label: 'Bloquear camada',
            run: () => {
              const current = useDocumentStore
                .getState()
                .document.layers.find((l) => l.id === layer.id);
              if (current && !current.locked) {
                useDocumentStore.getState().execute(layerLockChanged(current, true));
              }
            },
          },
        }
      : {}),
  });
  return null;
}

/** Esc cancela; acompanha Shift; a imagem some → sai. */
export function useCalibrationTool() {
  const tool = useUiStore((s) => s.tool);
  const imageId = useCalibrationStore((s) => s.imageId);
  const exists = useDocumentStore((s) => (imageId ? imageId in s.document.elements : false));
  useEffect(() => {
    if (tool !== 'calibrate') {
      if (useCalibrationStore.getState().imageId) {
        useCalibrationStore.setState({ imageId: null, a: null, b: null });
      }
      return;
    }
    if (!exists) {
      endCalibration();
      return;
    }
    const track = (e: KeyboardEvent | PointerEvent) => {
      if (useCalibrationStore.getState().shift !== e.shiftKey) {
        useCalibrationStore.setState({ shift: e.shiftKey });
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      track(e);
      if (e.key !== 'Escape' || (isTextInput(e.target) && !useCalibrationStore.getState().b)) {
        return;
      }
      endCalibration();
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', track);
    window.addEventListener('pointermove', track);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', track);
      window.removeEventListener('pointermove', track);
    };
  }, [tool, exists]);
}
