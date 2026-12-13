import type Konva from 'konva';
import { useEffect, useRef } from 'react';
import type { KonvaEventObject } from 'konva/lib/Node';
import { Stage } from 'react-konva';
import { isSelectable } from '@/domain/model/queries';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import { getSelection } from '../selection/useSelection';
import { useMarqueeSelection } from '../selection/useMarqueeSelection';
import { OpeningPreview } from '../tools/opening/OpeningPreview';
import { openingKindOf, openingToolClick, useOpeningTool } from '../tools/opening/openingTool';
import { DimensionPreview } from '../tools/dimension/DimensionPreview';
import {
  cancelDimension,
  dimensionToolClick,
  useDimensionTool,
} from '../tools/dimension/dimensionTool';
import { CalibrationPreview } from '../tools/calibrate/CalibrationPreview';
import { calibrationClick, useCalibrationTool } from '../tools/calibrate/calibrateTool';
import { FurniturePreview } from '../tools/furniture/FurniturePreview';
import { furnitureToolClick, useFurnitureTool } from '../tools/furniture/furnitureTool';
import { RoomPreview } from '../tools/room/RoomPreview';
import { cancelRoomPolygon, roomToolClick, useRoomTool } from '../tools/room/roomTool';
import { finishWallChain, wallToolClick } from '../tools/wall/wallTool';
import { WallPreview } from '../tools/wall/WallPreview';
import { useWallTool } from '../tools/wall/useWallTool';
import { screenToDocument } from '../viewport/viewport';
import { SuggestionsLayer } from '../../assistant/SuggestionsLayer';
import { CanvasContextMenu } from './CanvasContextMenu';
import { ContentLayer } from './ContentLayer';
import { GridLayer } from './GridLayer';
import { InteractionLayer } from './InteractionLayer';
import { ScaleBar } from './ScaleBar';
import { usePanZoom } from './usePanZoom';

/**
 * Antes de o menu de contexto abrir: botão direito sobre um elemento não selecionado o seleciona;
 * sobre o vazio, limpa a seleção; sobre as alças, mantém a seleção atual.
 */
function selectForContextMenu(e: KonvaEventObject<PointerEvent>) {
  if (useUiStore.getState().tool === 'wall') finishWallChain();
  if (useUiStore.getState().tool === 'room') cancelRoomPolygon();
  if (useUiStore.getState().tool === 'dimension') cancelDimension();
  const stage = e.target.getStage();
  if (e.target === stage) {
    useSelectionStore.getState().clear();
    return;
  }
  const id = e.target.id();
  const doc = useDocumentStore.getState().document;
  if (id in doc.elements && isSelectable(doc, id) && !getSelection().includes(id)) {
    useSelectionStore.getState().setSelection([id]);
  }
}

/**
 * Área de desenho (Konva). As camadas técnicas do Konva são fixas:
 * grade · conteúdo do documento · interação (seleção, alças).
 */
export function EditorCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<Konva.Layer>(null);
  const size = useViewportStore((s) => s.size);
  const viewport = useViewportStore((s) => s.viewport);
  const { marquee, onStagePointerDown } = useMarqueeSelection();
  const tool = useUiStore((s) => s.tool);
  const assistantOpen = useUiStore((s) => s.isAssistantOpen);

  usePanZoom(containerRef);
  useWallTool();
  useOpeningTool();
  useRoomTool();
  useDimensionTool();
  useFurnitureTool();
  useCalibrationTool();
  const openingKind = openingKindOf(tool);

  const onPointerDown = (e: KonvaEventObject<PointerEvent>) => {
    if (tool === 'select') {
      onStagePointerDown(e);
      return;
    }
    const pointer = e.target.getStage()?.getPointerPosition();
    if (e.evt.button !== 0 || !pointer) return;
    const raw = screenToDocument(pointer, useViewportStore.getState().viewport);
    if (openingKind) openingToolClick(raw, openingKind, e.evt.altKey);
    else if (tool === 'room') roomToolClick(raw, e.evt.altKey);
    else if (tool === 'dimension') dimensionToolClick(raw, e.evt.shiftKey, e.evt.altKey);
    else if (tool === 'furniture') furnitureToolClick(raw, e.evt.altKey);
    else if (tool === 'calibrate') calibrationClick(raw, e.evt.shiftKey);
    else wallToolClick(raw, { shift: e.evt.shiftKey, alt: e.evt.altKey });
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      useViewportStore.getState().setSize({ width: Math.floor(width), height: Math.floor(height) });
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <CanvasContextMenu>
      <div
        ref={containerRef}
        className={`absolute inset-0 overflow-hidden ${tool !== 'select' ? 'cursor-crosshair' : ''}`}
      >
        {size && (
          <Stage
            width={size.width}
            height={size.height}
            onPointerDown={onPointerDown}
            onContextMenu={selectForContextMenu}
          >
            <GridLayer size={size} viewport={viewport} />
            <ContentLayer ref={contentRef} viewport={viewport} />
            <InteractionLayer contentRef={contentRef} viewport={viewport} marquee={marquee} />
            {tool === 'wall' && <WallPreview viewport={viewport} />}
            {openingKind && <OpeningPreview viewport={viewport} kind={openingKind} />}
            {tool === 'room' && <RoomPreview viewport={viewport} />}
            {tool === 'dimension' && <DimensionPreview viewport={viewport} />}
            {tool === 'furniture' && <FurniturePreview viewport={viewport} />}
            {tool === 'calibrate' && <CalibrationPreview viewport={viewport} />}
            {assistantOpen && tool !== 'furniture' && <SuggestionsLayer viewport={viewport} />}
          </Stage>
        )}
        <ScaleBar />
      </div>
    </CanvasContextMenu>
  );
}
