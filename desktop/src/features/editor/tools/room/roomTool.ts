import { useEffect } from 'react';
import { create } from 'zustand';
import { roomCreated } from '@/domain/commands/commands';
import { createLayer, type Layer } from '@/domain/model/document';
import { createRoomElement, type RoomBoundary } from '@/domain/model/elements';
import type { Id, Point } from '@/domain/model/primitives';
import { roomLayerId } from '@/domain/rooms/operations';
import { faceAt, rooms } from '@/domain/rooms/rooms';
import { WallError } from '@/domain/walls/errors';
import { distance } from '@/domain/walls/geometry';
import { snapWallPoint, type WallSnap } from '@/domain/walls/snap';
import { isTextInput } from '@/lib/dom';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import { SNAP_TOLERANCE_PX } from '../wall/wallTool';

/*
 * Ferramenta Ambiente (docs/rooms.md): clique dentro de uma região fechada por paredes cria o
 * ambiente ligado a elas; fora, os cliques desenham um polígono livre (fecha no primeiro ponto
 * ou com Enter; Backspace desfaz o último ponto; Esc cancela).
 */

interface RoomToolState {
  /** Pontos do polígono livre em desenho (vazio = nenhum). */
  points: Point[];
  alt: boolean;
}

export const useRoomToolStore = create<RoomToolState>()(() => ({ points: [], alt: false }));

function notifyError(title: string, description?: string) {
  useNotificationStore.getState().notify({ kind: 'error', title, description });
}

/** Encaixe dos pontos do polígono livre: nó → eixo de parede → grade (Alt solta). */
export function roomSnapAt(raw: Point, alt: boolean): WallSnap {
  const { document } = useDocumentStore.getState();
  const scale = useViewportStore.getState().viewport.scale;
  if (alt) return { kind: 'free', point: raw };
  return snapWallPoint(document, raw, {
    toleranceMm: SNAP_TOLERANCE_PX / scale,
    gridMm: document.settings.snapToGrid ? document.settings.gridMm : null,
  });
}

/** Camada destino (existente ou nova "Ambientes"); null + aviso se bloqueada/oculta. */
function targetLayer(): Layer | Id | null {
  const { document } = useDocumentStore.getState();
  const id = roomLayerId(document);
  if (!id) return createLayer('Ambientes');
  const layer = document.layers.find((l) => l.id === id);
  if (layer && (layer.locked || !layer.visible)) {
    notifyError(
      `A camada "${layer.name}" está ${layer.locked ? 'bloqueada' : 'oculta'}`,
      'Desbloqueie ou mostre a camada para criar ambientes.',
    );
    return null;
  }
  return id;
}

function createRoom(boundary: RoomBoundary) {
  const layer = targetLayer();
  if (!layer) return;
  const { document, execute } = useDocumentStore.getState();
  const room = createRoomElement({
    layerId: typeof layer === 'string' ? layer : layer.id,
    name: `Ambiente ${String(rooms(document).length + 1)}`,
    boundary,
  });
  try {
    execute(roomCreated(layer, room));
    useSelectionStore.getState().setSelection([room.id]);
  } catch (error) {
    if (!(error instanceof WallError)) throw error;
    notifyError('Não foi possível criar o ambiente', error.message);
  }
}

/** Termina o polígono livre (precisa de 3 pontos). */
export function finishRoomPolygon() {
  const { points } = useRoomToolStore.getState();
  useRoomToolStore.setState({ points: [] });
  if (points.length >= 3) createRoom({ kind: 'free', points });
}

export function cancelRoomPolygon() {
  useRoomToolStore.setState({ points: [] });
}

/** Clique com a ferramenta Ambiente. */
export function roomToolClick(raw: Point, alt: boolean) {
  const { points } = useRoomToolStore.getState();
  if (points.length === 0) {
    const cycle = faceAt(useDocumentStore.getState().document, raw);
    if (cycle) {
      createRoom({ kind: 'walls', nodeIds: cycle });
      return;
    }
  }
  const { point } = roomSnapAt(raw, alt);
  const first = points[0];
  const scale = useViewportStore.getState().viewport.scale;
  if (first && points.length >= 3 && distance(first, point) <= SNAP_TOLERANCE_PX / scale) {
    finishRoomPolygon();
    return;
  }
  const last = points.at(-1);
  if (last && distance(last, point) < 1) return; // mesmo ponto (duplo clique)
  useRoomToolStore.setState({ points: [...points, point] });
}

/** Teclado (Enter, Esc, Backspace) e Alt enquanto a ferramenta está ativa. */
export function useRoomTool() {
  const tool = useUiStore((s) => s.tool);
  useEffect(() => {
    if (tool !== 'room') {
      cancelRoomPolygon();
      return;
    }
    const track = (e: KeyboardEvent | PointerEvent) => {
      if (useRoomToolStore.getState().alt !== e.altKey)
        useRoomToolStore.setState({ alt: e.altKey });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      track(e);
      const { points } = useRoomToolStore.getState();
      if (points.length === 0 || isTextInput(e.target, e.key) || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Enter') finishRoomPolygon();
      else if (e.key === 'Escape') cancelRoomPolygon();
      else if (e.key === 'Backspace') useRoomToolStore.setState({ points: points.slice(0, -1) });
      else return;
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
  }, [tool]);
}
