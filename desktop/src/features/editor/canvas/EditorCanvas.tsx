import type Konva from 'konva';
import { useEffect, useRef } from 'react';
import { Stage } from 'react-konva';
import { useViewportStore } from '@/stores/viewportStore';
import { useMarqueeSelection } from '../selection/useMarqueeSelection';
import { ContentLayer } from './ContentLayer';
import { GridLayer } from './GridLayer';
import { InteractionLayer } from './InteractionLayer';
import { ScaleBar } from './ScaleBar';
import { usePanZoom } from './usePanZoom';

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

  usePanZoom(containerRef);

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
    <div ref={containerRef} className="absolute inset-0 overflow-hidden">
      {size && (
        <Stage width={size.width} height={size.height} onPointerDown={onStagePointerDown}>
          <GridLayer size={size} viewport={viewport} />
          <ContentLayer ref={contentRef} viewport={viewport} />
          <InteractionLayer contentRef={contentRef} viewport={viewport} marquee={marquee} />
        </Stage>
      )}
      <ScaleBar />
    </div>
  );
}
