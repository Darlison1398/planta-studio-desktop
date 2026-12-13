import { StatusBar } from '@/components/layout/StatusBar';
import { TopBar } from '@/components/layout/TopBar';
import { LayersPanel } from '@/features/layers/LayersPanel';
import { PropertiesPanel } from '@/features/properties/PropertiesPanel';
import { useUiStore } from '@/stores/uiStore';
import { EditorCanvas } from './canvas/EditorCanvas';
import { CursorReadout } from './CursorReadout';
import { ZoomControls } from './ZoomControls';

/**
 * Estrutura da tela do editor:
 * barra superior · [ferramentas | área de desenho | inspetor] · barra de status.
 */
export function EditorScreen() {
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
      <TopBar />
      <div className="flex min-h-0">
        {/* As ferramentas entram aqui à medida que forem implementadas (1.5 em diante). */}
        <nav aria-label="Ferramentas" className="w-11 shrink-0 border-r border-line bg-panel" />
        <main aria-label="Área de desenho" className="relative min-w-0 flex-1 bg-canvas">
          <EditorCanvas />
        </main>
        {isInspectorOpen && (
          <aside
            aria-label="Painel lateral"
            className="flex w-72 shrink-0 flex-col border-l border-line bg-panel"
          >
            <PropertiesPanel />
            <LayersPanel />
          </aside>
        )}
      </div>
      <StatusBar>
        <CursorReadout />
        <ZoomControls />
      </StatusBar>
    </div>
  );
}
