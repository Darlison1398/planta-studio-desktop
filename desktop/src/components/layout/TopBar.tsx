import { PanelRight } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { useUiStore } from '@/stores/uiStore';

export function TopBar() {
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const toggleInspector = useUiStore((s) => s.toggleInspector);

  return (
    <header className="flex h-10 items-center justify-between border-b border-line bg-panel px-3">
      <span className="font-semibold">Planta Studio</span>
      <div className="flex items-center gap-1">
        <IconButton
          label={isInspectorOpen ? 'Ocultar painel lateral' : 'Mostrar painel lateral'}
          icon={PanelRight}
          pressed={isInspectorOpen}
          onClick={toggleInspector}
        />
      </div>
    </header>
  );
}
