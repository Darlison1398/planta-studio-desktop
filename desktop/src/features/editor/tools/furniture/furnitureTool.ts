import { useEffect } from 'react';
import { create } from 'zustand';
import { furniturePlaced } from '@/domain/commands/commands';
import { catalogItem, type CatalogItem } from '@/domain/furniture/catalog';
import { furnitureLayerId } from '@/domain/furniture/operations';
import { snapFurnitureToWall } from '@/domain/furniture/wallSnap';
import { normalizeDegrees, rotatedHalfExtents } from '@/domain/geometry/bounds';
import { snapCenterToGrid } from '@/domain/geometry/snap';
import { createLayer, type Layer } from '@/domain/model/document';
import { createFurnitureElement } from '@/domain/model/elements';
import type { Id, Point } from '@/domain/model/primitives';
import { isTextInput } from '@/lib/dom';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';

/*
 * Ferramenta Móveis (docs/furniture.md): escolha um item no catálogo; ele fica preso ao cursor
 * em tamanho real. R gira 90°, clique coloca (e continua preso, para colocar outro), Esc solta.
 * Itens com costas encostam na parede perto (docs/furniture.md).
 */

interface FurnitureToolState {
  /** Item preso ao cursor (null: nenhum). */
  itemId: string | null;
  rotationDeg: number;
  alt: boolean;
}

export const useFurnitureToolStore = create<FurnitureToolState>()(() => ({
  itemId: null,
  rotationDeg: 0,
  alt: false,
}));

export function pickFurniture(itemId: string) {
  const { itemId: current } = useFurnitureToolStore.getState();
  // Clicar de novo no mesmo item solta; outro item começa sem rotação.
  useFurnitureToolStore.setState(
    current === itemId ? { itemId: null } : { itemId, rotationDeg: 0 },
  );
}

export function releaseFurniture() {
  useFurnitureToolStore.setState({ itemId: null });
}

export function rotateHeldFurniture() {
  useFurnitureToolStore.setState((s) => ({ rotationDeg: normalizeDegrees(s.rotationDeg + 90) }));
}

export function heldItem(): CatalogItem | null {
  const { itemId } = useFurnitureToolStore.getState();
  return itemId ? (catalogItem(itemId) ?? null) : null;
}

/** Distância (px na tela) em que o móvel com costas é atraído pela parede. */
export const WALL_SNAP_PX = 24;

/**
 * Onde o móvel fica com o cursor em `raw`: itens com costas encostam na parede perto (girando
 * de frente para o cômodo); senão as bordas encaixam na grade, na rotação escolhida. Alt solta.
 */
export function furniturePlacementAt(
  item: CatalogItem,
  raw: Point,
  alt: boolean,
): { center: Point; rotationDeg: number; onWall: boolean } {
  const { document } = useDocumentStore.getState();
  const { settings } = document;
  const { rotationDeg } = useFurnitureToolStore.getState();
  if (alt) return { center: raw, rotationDeg, onWall: false };
  if (item.againstWall) {
    const scale = useViewportStore.getState().viewport.scale;
    const snap = snapFurnitureToWall(document, item, raw, WALL_SNAP_PX / scale);
    if (snap) return { ...snap, onWall: true };
  }
  if (!settings.snapToGrid) return { center: raw, rotationDeg, onWall: false };
  const half = rotatedHalfExtents(item.widthMm, item.depthMm, rotationDeg);
  return { center: snapCenterToGrid(raw, half, settings.gridMm), rotationDeg, onWall: false };
}

function targetLayer(): Layer | Id | null {
  const { document } = useDocumentStore.getState();
  const id = furnitureLayerId(document);
  if (!id) return createLayer('Móveis');
  const layer = document.layers.find((l) => l.id === id);
  if (layer && (layer.locked || !layer.visible)) {
    useNotificationStore.getState().notify({
      kind: 'error',
      title: `A camada "${layer.name}" está ${layer.locked ? 'bloqueada' : 'oculta'}`,
      description: 'Desbloqueie ou mostre a camada para colocar móveis.',
    });
    return null;
  }
  return id;
}

/** Clique com a ferramenta: coloca o item preso ao cursor (que continua preso). */
export function furnitureToolClick(raw: Point, alt: boolean) {
  const item = heldItem();
  if (!item) return;
  const layer = targetLayer();
  if (!layer) return;
  const { center, rotationDeg } = furniturePlacementAt(item, raw, alt);
  const element = {
    ...createFurnitureElement({
      layerId: typeof layer === 'string' ? layer : layer.id,
      catalogId: item.id,
      center,
      rotationDeg,
      widthMm: item.widthMm,
      depthMm: item.depthMm,
      tallMm: item.tallMm,
    }),
    name: item.name,
  };
  useDocumentStore.getState().execute(furniturePlaced(layer, element, item.name));
}

/** R gira o item preso; Esc solta; acompanha Alt. Trocar de ferramenta solta. */
export function useFurnitureTool() {
  const tool = useUiStore((s) => s.tool);
  useEffect(() => {
    if (tool !== 'furniture') {
      releaseFurniture();
      return;
    }
    const trackAlt = (e: KeyboardEvent | PointerEvent) => {
      if (useFurnitureToolStore.getState().alt !== e.altKey) {
        useFurnitureToolStore.setState({ alt: e.altKey });
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      trackAlt(e);
      if (isTextInput(e.target, e.key) || e.ctrlKey || e.metaKey) return;
      if (!useFurnitureToolStore.getState().itemId) return;
      if (e.key === 'Escape') releaseFurniture();
      else if (e.code === 'KeyR' && !e.repeat) rotateHeldFurniture();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', trackAlt);
    window.addEventListener('pointermove', trackAlt);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', trackAlt);
      window.removeEventListener('pointermove', trackAlt);
    };
  }, [tool]);
}
