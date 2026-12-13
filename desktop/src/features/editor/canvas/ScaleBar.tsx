import { useViewportStore } from '@/stores/viewportStore';
import { scaleBar } from '../viewport/grid';

/** Barra de escala no canto do canvas: mostra quanto mede um trecho da tela no zoom atual. */
export function ScaleBar() {
  const scale = useViewportStore((s) => s.viewport.scale);
  const bar = scaleBar(scale);

  return (
    <div className="pointer-events-none absolute bottom-3 left-3 flex flex-col items-start gap-1 text-[11px] text-muted">
      <span>{bar.label}</span>
      <div
        className="h-1.5 border-x border-b border-muted"
        style={{ width: `${String(bar.widthPx)}px` }}
      />
    </div>
  );
}
