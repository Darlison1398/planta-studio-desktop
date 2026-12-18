import type { KonvaEventObject } from 'konva/lib/Node';
import { useEffect, useRef, useState } from 'react';
import { Circle, Group, Layer, Line, Rect } from 'react-konva';
import type { Id, Point } from '@/domain/model/primitives';
import { isTextInput } from '@/lib/dom';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { canvasTheme } from '../editor/canvas/canvasTheme';
import { screenToDocument, type Viewport } from '../editor/viewport/viewport';
import type { DocumentStroke } from '@/domain/vision/brush';
import {
  beginStroke,
  continueStroke,
  currentStrokes,
  endStroke,
  stopBrush,
  useObjectRemoval,
} from './objectRemoval';
import {
  cancelRegionPick,
  currentRegion,
  currentSuggestions,
  discardSuggestion,
  finishRegionPick,
  useWallDetection,
} from './wallDetection';

const MIN_HIT_PX = 10;

function pointerDoc(e: KonvaEventObject<PointerEvent>): Point | null {
  const pointer = e.target.getStage()?.getPointerPosition();
  return pointer ? screenToDocument(pointer, useViewportStore.getState().viewport) : null;
}

/** Arrastar um retângulo sobre o desenho para escolher a região analisada. Esc cancela. */
function RegionPicker({ viewport }: { viewport: Viewport }) {
  const size = useViewportStore((s) => s.size);
  const [start, setStart] = useState<Point | null>(null);
  const [end, setEnd] = useState<Point | null>(null);
  const drag = useRef<{ start: Point; end: Point } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isTextInput(e.target, e.key)) cancelRegionPick();
    };
    // Soltar o botão fora do canvas (sobre um painel) também termina o arrasto.
    const onUp = () => {
      const current = drag.current;
      drag.current = null;
      setStart(null);
      setEnd(null);
      if (current) finishRegionPick(current.start, current.end);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (!size) return null;
  const s = viewport.scale;
  return (
    <>
      <Rect
        name="region-picker"
        x={-viewport.x / s}
        y={-viewport.y / s}
        width={size.width / s}
        height={size.height / s}
        fill="rgba(0, 0, 0, 0.001)"
        onPointerDown={(e) => {
          e.cancelBubble = true;
          if (e.evt.button !== 0) return;
          const p = pointerDoc(e);
          if (!p) return;
          drag.current = { start: p, end: p };
          setStart(p);
          setEnd(p);
        }}
        onPointerMove={(e) => {
          const p = pointerDoc(e);
          if (!drag.current || !p) return;
          drag.current.end = p;
          setEnd(p);
        }}
      />
      {start && end && <RegionRect a={start} b={end} />}
    </>
  );
}

function StrokeShape({ stroke }: { stroke: DocumentStroke }) {
  const { points, radiusMm } = stroke;
  const first = points[0];
  if (!first) return null;
  if (points.length === 1) {
    return <Circle x={first.x} y={first.y} radius={radiusMm} fill={canvasTheme.brush} />;
  }
  return (
    <Line
      points={points.flatMap((p) => [p.x, p.y])}
      stroke={canvasTheme.brush}
      strokeWidth={2 * radiusMm}
      lineCap="round"
      lineJoin="round"
    />
  );
}

/** Área pintada (todas as pinceladas da imagem), num grupo semitransparente sem sobreposição. */
function BrushStrokes() {
  const state = useObjectRemoval();
  const strokes = currentStrokes(state);
  const all = state.drawing ? [...strokes, state.drawing] : strokes;
  if (all.length === 0) return null;
  return (
    <Group name="brush-strokes" opacity={canvasTheme.brushOpacity} listening={false}>
      {all.map((s, i) => (
        <StrokeShape key={i} stroke={s} />
      ))}
    </Group>
  );
}

/** Pintar sobre o desenho com o botão esquerdo. Esc para de pintar. */
function BrushPainter({ viewport }: { viewport: Viewport }) {
  const size = useViewportStore((s) => s.size);
  const radiusMm = useObjectRemoval((s) => s.radiusMm);
  const [cursor, setCursor] = useState<Point | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isTextInput(e.target, e.key)) stopBrush();
    };
    // Soltar o botão fora do canvas (sobre um painel) também termina o traço.
    const onUp = () => {
      endStroke();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerup', onUp);
      endStroke();
    };
  }, []);

  if (!size) return null;
  const s = viewport.scale;
  return (
    <>
      <Rect
        name="brush-painter"
        x={-viewport.x / s}
        y={-viewport.y / s}
        width={size.width / s}
        height={size.height / s}
        fill="rgba(0, 0, 0, 0.001)"
        onPointerDown={(e) => {
          e.cancelBubble = true;
          if (e.evt.button !== 0) return;
          const p = pointerDoc(e);
          if (p) beginStroke(p);
        }}
        onPointerMove={(e) => {
          const p = pointerDoc(e);
          setCursor(p);
          if (p) continueStroke(p);
        }}
        onPointerLeave={() => {
          setCursor(null);
        }}
      />
      {cursor && (
        <Circle
          name="brush-cursor"
          x={cursor.x}
          y={cursor.y}
          radius={radiusMm}
          stroke={canvasTheme.brush}
          strokeWidth={1.5}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
    </>
  );
}

function RegionRect({ a, b }: { a: Point; b: Point }) {
  return (
    <Rect
      name="detection-region"
      x={Math.min(a.x, b.x)}
      y={Math.min(a.y, b.y)}
      width={Math.abs(b.x - a.x)}
      height={Math.abs(b.y - a.y)}
      stroke={canvasTheme.selection}
      strokeWidth={2}
      strokeScaleEnabled={false}
      dash={[8, 5]}
      dashEnabled
      listening={false}
    />
  );
}

/**
 * Camada do assistente sobre o desenho: a área pintada para remover objetos (vermelho
 * translúcido), a região escolhida (tracejado azul) e as paredes
 * sugeridas pela detecção (faixa na espessura detectada com o eixo tracejado). Clique numa
 * sugestão a descarta (sem passar o clique para a ferramenta ativa).
 */
export function SuggestionsLayer({ viewport }: { viewport: Viewport }) {
  const state = useWallDetection();
  const removal = useObjectRemoval();
  useDocumentStore((s) => s.document); // as sugestões somem se a imagem for apagada
  useSelectionStore((s) => s.selectedIds); // a região vale para a imagem a analisar
  const suggestions = currentSuggestions(state);
  const region = currentRegion(state);
  const [hover, setHover] = useState<Id | null>(null);
  const painted = currentStrokes(removal).length > 0 || removal.drawing !== null;
  if (
    suggestions.length === 0 &&
    !region &&
    !state.pickingRegion &&
    !removal.brushing &&
    !painted
  ) {
    return null;
  }

  const setCursor = (e: KonvaEventObject<PointerEvent>, cursor: string) => {
    const container = e.target.getStage()?.container();
    if (container) container.style.cursor = cursor;
  };

  return (
    <Layer x={viewport.x} y={viewport.y} scaleX={viewport.scale} scaleY={viewport.scale}>
      {region && !state.pickingRegion && <RegionRect a={region.a} b={region.b} />}
      {suggestions.map((s) => {
        const points = [s.a.x, s.a.y, s.b.x, s.b.y];
        const hovered = hover === s.id;
        return [
          <Line
            key={s.id}
            id={s.id}
            name="wall-suggestion"
            points={points}
            stroke={hovered ? canvasTheme.suggestionDiscard : canvasTheme.suggestionFill}
            strokeWidth={s.thicknessMm}
            lineCap="square"
            hitStrokeWidth={Math.max(s.thicknessMm, MIN_HIT_PX / viewport.scale)}
            listening={!state.pickingRegion}
            onPointerEnter={(e) => {
              setHover(s.id);
              setCursor(e, 'pointer');
            }}
            onPointerLeave={(e) => {
              setHover(null);
              setCursor(e, '');
            }}
            onPointerDown={(e) => {
              e.cancelBubble = true;
              if (e.evt.button !== 0) return;
              setHover(null);
              setCursor(e, '');
              discardSuggestion(s.id);
            }}
          />,
          <Line
            key={`${s.id}-axis`}
            points={points}
            stroke={canvasTheme.suggestion}
            strokeWidth={2}
            strokeScaleEnabled={false}
            dash={[6 / viewport.scale, 4 / viewport.scale]}
            listening={false}
          />,
        ];
      })}
      <BrushStrokes />
      {state.pickingRegion && <RegionPicker viewport={viewport} />}
      {removal.brushing && !state.pickingRegion && <BrushPainter viewport={viewport} />}
    </Layer>
  );
}
