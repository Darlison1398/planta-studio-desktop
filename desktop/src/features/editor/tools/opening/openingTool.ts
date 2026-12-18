import { useEffect } from 'react';
import { create } from 'zustand';
import { openingPlaced } from '@/domain/commands/commands';
import { createOpeningElement, type OpeningKind } from '@/domain/model/elements';
import type { Point } from '@/domain/model/primitives';
import { WallError } from '@/domain/walls/errors';
import { openingPlacementAt, type OpeningPlacement } from '@/domain/walls/openingPlacement';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import { SNAP_TOLERANCE_PX } from '../wall/wallTool';

/** Ferramentas Porta e Janela: o tipo de abertura que cada uma coloca. */
export function openingKindOf(tool: string): OpeningKind | null {
  return tool === 'door' ? 'door' : tool === 'window' ? 'window' : null;
}

/** Alt pressionado (solta o encaixe na grade), acompanhado enquanto a ferramenta está ativa. */
export const useOpeningToolStore = create<{ alt: boolean }>()(() => ({ alt: false }));

/** Onde a abertura cairia com o cursor em `cursor` (mm). */
export function openingPlacementFor(
  cursor: Point,
  kind: OpeningKind,
  alt: boolean,
): OpeningPlacement | null {
  const { document } = useDocumentStore.getState();
  const { settings } = document;
  return openingPlacementAt(document, cursor, kind, {
    toleranceMm: SNAP_TOLERANCE_PX / useViewportStore.getState().viewport.scale,
    gridMm: settings.snapToGrid && !alt ? settings.gridMm : null,
  });
}

function notifyError(title: string, description: string) {
  useNotificationStore.getState().notify({ kind: 'error', title, description });
}

/** Clique com a ferramenta: coloca a abertura na parede sob o cursor (fora de parede: nada). */
export function openingToolClick(cursor: Point, kind: OpeningKind, alt: boolean) {
  const placement = openingPlacementFor(cursor, kind, alt);
  if (!placement) return;
  const title =
    kind === 'door' ? 'Não foi possível colocar a porta' : 'Não foi possível colocar a janela';
  if (placement.problem) {
    notifyError(title, placement.problem);
    return;
  }
  const { document, execute } = useDocumentStore.getState();
  const wall = document.elements[placement.wallId];
  if (wall?.type !== 'wall') return;
  try {
    execute(
      openingPlaced(
        createOpeningElement({
          layerId: wall.layerId,
          wallId: wall.id,
          kind,
          offsetMm: placement.offsetMm,
          hinge: placement.hinge,
          swing: placement.swing,
          style: useUiStore.getState().doorStyle,
        }),
      ),
    );
  } catch (error) {
    if (!(error instanceof WallError)) throw error;
    notifyError(title, error.message);
  }
}

/** Acompanha o Alt enquanto Porta ou Janela está ativa (a prévia segue o que o clique fará). */
export function useOpeningTool() {
  const tool = useUiStore((s) => s.tool);
  useEffect(() => {
    if (!openingKindOf(tool)) return;
    const track = (e: KeyboardEvent | PointerEvent) => {
      if (useOpeningToolStore.getState().alt !== e.altKey) {
        useOpeningToolStore.setState({ alt: e.altKey });
      }
    };
    window.addEventListener('keydown', track);
    window.addEventListener('keyup', track);
    window.addEventListener('pointermove', track);
    return () => {
      window.removeEventListener('keydown', track);
      window.removeEventListener('keyup', track);
      window.removeEventListener('pointermove', track);
      useOpeningToolStore.setState({ alt: false });
    };
  }, [tool]);
}
