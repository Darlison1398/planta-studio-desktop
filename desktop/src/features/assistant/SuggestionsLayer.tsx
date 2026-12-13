import type { KonvaEventObject } from 'konva/lib/Node';
import { useState } from 'react';
import { Layer, Line } from 'react-konva';
import type { Id } from '@/domain/model/primitives';
import { useDocumentStore } from '@/stores/documentStore';
import { canvasTheme } from '../editor/canvas/canvasTheme';
import type { Viewport } from '../editor/viewport/viewport';
import { currentSuggestions, discardSuggestion, useWallDetection } from './wallDetection';

const MIN_HIT_PX = 10;

/**
 * Paredes sugeridas pela detecção, sobre o desenho: faixa na espessura detectada com o eixo
 * tracejado. Clique numa delas a descarta (sem passar o clique para a ferramenta ativa).
 */
export function SuggestionsLayer({ viewport }: { viewport: Viewport }) {
  const state = useWallDetection();
  useDocumentStore((s) => s.document); // as sugestões somem se a imagem for apagada
  const suggestions = currentSuggestions(state);
  const [hover, setHover] = useState<Id | null>(null);
  if (suggestions.length === 0) return null;

  const setCursor = (e: KonvaEventObject<PointerEvent>, cursor: string) => {
    const container = e.target.getStage()?.container();
    if (container) container.style.cursor = cursor;
  };

  return (
    <Layer x={viewport.x} y={viewport.y} scaleX={viewport.scale} scaleY={viewport.scale}>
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
    </Layer>
  );
}
