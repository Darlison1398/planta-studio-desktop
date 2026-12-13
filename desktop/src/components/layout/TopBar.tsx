import { Keyboard, PanelRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { useUiStore } from '@/stores/uiStore';

/** Barra superior: nome do app, ações da tela atual (`children`) e alternância do painel lateral. */
export function TopBar({ children }: { children?: ReactNode }) {
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const toggleInspector = useUiStore((s) => s.toggleInspector);
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen);

  return (
    <header className="flex h-10 items-center justify-between border-b border-line bg-panel px-3">
      <div className="flex items-center gap-4">
        <span className="font-semibold">Planta Studio</span>
        {children}
      </div>
      <div className="flex items-center gap-1">
        <IconButton
          label="Atalhos de teclado (?)"
          icon={Keyboard}
          onClick={() => {
            setShortcutsOpen(true);
          }}
        />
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
