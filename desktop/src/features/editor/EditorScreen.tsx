import { StatusBar } from '@/components/layout/StatusBar';
import { TopBar } from '@/components/layout/TopBar';
import { ProjectHeader } from '@/features/projects/ProjectHeader';
import { LayersPanel } from '@/features/layers/LayersPanel';
import { AssistantPanel } from '@/features/assistant/AssistantPanel';
import { FurnitureCatalog } from '@/features/furniture/FurnitureCatalog';
import { PropertiesPanel } from '@/features/properties/PropertiesPanel';
import { useUiStore } from '@/stores/uiStore';
import { EditorCanvas } from './canvas/EditorCanvas';
import { CalibrationBar } from './tools/calibrate/CalibrationBar';
import { ToolRail } from './ToolRail';
import { ExportButton } from '@/features/export/ExportButton';
import { View3D } from '@/features/view3d/View3D';
import { ViewToggle } from '@/features/view3d/ViewToggle';
import { ExportDialog } from '@/features/export/ExportDialog';
import { SheetButton } from '@/features/sheet/SheetButton';
import { SheetDialog } from '@/features/sheet/SheetDialog';
import { UndoRedoButtons } from './UndoRedoButtons';
import { useEditorShortcuts } from './shortcuts/useEditorShortcuts';
import { CursorReadout } from './CursorReadout';
import { ZoomControls } from './ZoomControls';

/**
 * Estrutura da tela do editor:
 * barra superior · [ferramentas | área de desenho | inspetor] · barra de status.
 */
export function EditorScreen() {
  const isInspectorOpen = useUiStore((s) => s.isInspectorOpen);
  const tool = useUiStore((s) => s.tool);
  const isAssistantOpen = useUiStore((s) => s.isAssistantOpen);
  const view = useUiStore((s) => s.view);
  useEditorShortcuts();

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
      <TopBar>
        <ProjectHeader />
        <div className="flex items-center gap-1">
          <ViewToggle />
          <ExportButton />
          <SheetButton />
          <UndoRedoButtons />
        </div>
      </TopBar>
      <div className="flex min-h-0">
        <ToolRail />
        <main aria-label="Área de desenho" className="relative min-w-0 flex-1 bg-canvas">
          {view === '3d' ? (
            <View3D />
          ) : (
            <>
              <EditorCanvas />
              {tool === 'furniture' ? <FurnitureCatalog /> : isAssistantOpen && <AssistantPanel />}
              {tool === 'calibrate' && <CalibrationBar />}
            </>
          )}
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
      <ExportDialog />
      <SheetDialog />
      <StatusBar>
        {view === '2d' && (
          <>
            <CursorReadout />
            <ZoomControls />
          </>
        )}
      </StatusBar>
    </div>
  );
}
