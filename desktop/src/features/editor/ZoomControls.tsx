import { ZoomIn, ZoomOut } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import { IconButton } from '@/components/ui/IconButton';
import { useViewportStore } from '@/stores/viewportStore';
import { MAX_SCALE, MIN_SCALE, zoomPercent } from './viewport/viewport';

export function ZoomControls() {
  const viewport = useViewportStore((s) => s.viewport);
  const zoomStep = useViewportStore((s) => s.zoomStep);
  const resetView = useViewportStore((s) => s.resetView);

  return (
    <div className="flex items-center">
      <IconButton
        label="Diminuir zoom"
        icon={ZoomOut}
        tooltipSide="top"
        disabled={viewport.scale <= MIN_SCALE}
        onClick={() => {
          zoomStep(-1);
        }}
      />
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            onClick={resetView}
            className="h-6 w-14 rounded tabular-nums hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
          >
            {zoomPercent(viewport)}%
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            sideOffset={6}
            className="rounded border border-line bg-panel px-2 py-1 text-xs text-fg shadow-lg"
          >
            Voltar a 100% com a origem no centro
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
      <IconButton
        label="Aumentar zoom"
        icon={ZoomIn}
        tooltipSide="top"
        disabled={viewport.scale >= MAX_SCALE}
        onClick={() => {
          zoomStep(1);
        }}
      />
    </div>
  );
}
