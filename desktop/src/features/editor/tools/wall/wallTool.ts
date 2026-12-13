import { create } from 'zustand';
import { wallDrawn } from '@/domain/commands/commands';
import { createLayer, MIN_WALL_LENGTH_MM } from '@/domain/model/document';
import type { Id, Point } from '@/domain/model/primitives';
import { parseLength } from '@/domain/units/length';
import { constrainAngle, distance, pointAtDistance } from '@/domain/walls/geometry';
import { WallError, wallLayerId, type WallEndpoint } from '@/domain/walls/operations';
import { snapToEndpoint, snapWallPoint, type WallSnap } from '@/domain/walls/snap';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useViewportStore } from '@/stores/viewportStore';

/** Distância de captura do encaixe, em px de tela (convertida para mm pelo zoom). */
export const SNAP_TOLERANCE_PX = 10;

export interface Modifiers {
  shift: boolean;
  alt: boolean;
}

interface WallToolState {
  /** De onde sai a próxima parede; null = esperando o primeiro clique. */
  anchor: { endpoint: WallEndpoint; point: Point } | null;
  /** Nós da sequência atual, em ordem (para fechar o contorno e para o Ctrl+Z). */
  chain: Id[];
  /** Comprimento sendo digitado; null quando não está digitando. */
  lengthText: string | null;
  modifiers: Modifiers;
}

/** Estado da ferramenta Parede (interface; não é salvo). */
export const useWallToolStore = create<WallToolState>()(() => ({
  anchor: null,
  chain: [],
  lengthText: null,
  modifiers: { shift: false, alt: false },
}));

const set = (patch: Partial<WallToolState>) => {
  useWallToolStore.setState(patch);
};

function notifyError(title: string, description?: string) {
  useNotificationStore.getState().notify({ kind: 'error', title, description });
}

/**
 * Onde o cursor encaixa: Alt desliga tudo; Shift trava em 45° a partir do ponto de partida
 * (o comprimento segue a grade); sem modificadores, nó → eixo de parede → grade.
 */
export function wallSnapAt(raw: Point, modifiers: Modifiers): WallSnap {
  const { document } = useDocumentStore.getState();
  const { settings } = document;
  const grid = settings.snapToGrid ? settings.gridMm : null;
  const anchor = useWallToolStore.getState().anchor;
  if (modifiers.alt) return { kind: 'free', point: raw };
  if (modifiers.shift && anchor) {
    let point = constrainAngle(anchor.point, raw);
    if (grid) {
      const length = Math.round(distance(anchor.point, point) / grid) * grid;
      if (length > 0) point = pointAtDistance(anchor.point, point, length);
    }
    return { kind: grid ? 'grid' : 'free', point };
  }
  const toleranceMm = SNAP_TOLERANCE_PX / useViewportStore.getState().viewport.scale;
  return snapWallPoint(document, raw, { toleranceMm, gridMm: grid });
}

/** Camada onde a parede vai: a de paredes existente, ou uma nova "Paredes". null = bloqueada. */
function targetLayer() {
  const { document } = useDocumentStore.getState();
  const id = wallLayerId(document);
  if (!id) return createLayer('Paredes');
  const layer = document.layers.find((l) => l.id === id);
  if (layer && (layer.locked || !layer.visible)) {
    notifyError(
      `A camada "${layer.name}" está ${layer.locked ? 'bloqueada' : 'oculta'}`,
      'Libere a camada no painel Camadas para desenhar paredes.',
    );
    return null;
  }
  return id;
}

/** Cria a parede do ponto de partida até `to` e continua a sequência a partir dele. */
function drawTo(to: WallEndpoint, point: Point) {
  const { anchor, chain } = useWallToolStore.getState();
  if (!anchor) return;
  // Clicar de novo no ponto de partida (inclusive o 2º clique de um duplo clique) termina.
  if (distance(anchor.point, point) < MIN_WALL_LENGTH_MM) {
    finishWallChain();
    return;
  }
  const layer = targetLayer();
  if (!layer) return;

  const { command, startNodeId, endNodeId } = wallDrawn({ layer, from: anchor.endpoint, to });
  try {
    useDocumentStore.getState().execute(command);
  } catch (error) {
    if (error instanceof WallError) {
      notifyError('Não foi possível desenhar a parede', error.message);
      return;
    }
    throw error;
  }
  const closesLoop = to.kind === 'node' && chain.includes(to.nodeId);
  const nextChain = [...(chain.length === 0 ? [startNodeId] : chain), endNodeId];
  if (closesLoop) {
    finishWallChain();
    return;
  }
  set({
    anchor: { endpoint: { kind: 'node', nodeId: endNodeId }, point },
    chain: nextChain,
    lengthText: null,
  });
}

/** Clique no canvas com a ferramenta Parede. */
export function wallToolClick(raw: Point, modifiers: Modifiers) {
  const snap = wallSnapAt(raw, modifiers);
  const { anchor } = useWallToolStore.getState();
  if (!anchor) {
    set({
      anchor: { endpoint: snapToEndpoint(snap), point: snap.point },
      chain: snap.kind === 'node' ? [snap.nodeId] : [],
    });
    return;
  }
  drawTo(snapToEndpoint(snap), snap.point);
}

/** Termina a sequência (Enter, Esc, clique no último ponto, trocar de ferramenta). */
export function finishWallChain() {
  set({ anchor: null, chain: [], lengthText: null });
}

/** Comprimento digitado: cria a parede com essa medida na direção do cursor. */
export function commitTypedLength(cursor: Point | null) {
  const { anchor, lengthText, modifiers } = useWallToolStore.getState();
  if (!anchor || lengthText === null) return;
  const unit = useDocumentStore.getState().document.settings.displayUnit;
  const parsed = parseLength(lengthText, unit);
  if (!parsed.ok || parsed.value < MIN_WALL_LENGTH_MM) {
    notifyError('Comprimento inválido', parsed.ok ? 'Mínimo de 1 cm.' : parsed.error);
    return;
  }
  const toward = cursor ? wallSnapAt(cursor, modifiers).point : anchor.point;
  const point = pointAtDistance(anchor.point, toward, parsed.value);
  drawTo({ kind: 'point', point }, point);
}

export function setLengthText(text: string | null) {
  set({ lengthText: text });
}

export function setModifiers(modifiers: Modifiers) {
  const current = useWallToolStore.getState().modifiers;
  if (current.shift !== modifiers.shift || current.alt !== modifiers.alt) set({ modifiers });
}

/**
 * Depois de mudanças no documento (Ctrl+Z, por exemplo): se o ponto de partida sumiu, volta
 * ao último nó da sequência que ainda existe; sem nenhum, termina a sequência.
 */
export function repairWallChain() {
  const { anchor, chain } = useWallToolStore.getState();
  if (!anchor) return;
  const { document } = useDocumentStore.getState();
  const endpoint = anchor.endpoint;
  const stillThere =
    endpoint.kind === 'point' ||
    (endpoint.kind === 'node' && endpoint.nodeId in document.wallNodes) ||
    (endpoint.kind === 'wall' && endpoint.wallId in document.elements);
  if (stillThere) return;
  const remaining = [...chain];
  while (remaining.length > 0) {
    const last = remaining.at(-1);
    const node = last ? document.wallNodes[last] : undefined;
    if (node && last) {
      set({
        anchor: { endpoint: { kind: 'node', nodeId: last }, point: { x: node.x, y: node.y } },
        chain: remaining,
      });
      return;
    }
    remaining.pop();
  }
  finishWallChain();
}
