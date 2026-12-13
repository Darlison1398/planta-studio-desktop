import {
  AppWindow,
  BrickWall,
  DoorOpen,
  MousePointer2,
  Ruler,
  Sofa,
  Sparkles,
  SquareDashed,
} from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { ImportImageButton } from '@/features/image-import/ImportImageButton';
import { useUiStore, type Tool } from '@/stores/uiStore';
import { selectTool } from './shortcuts/actions';

const TOOLS: { tool: Tool; label: string; icon: typeof MousePointer2 }[] = [
  { tool: 'select', label: 'Selecionar (V)', icon: MousePointer2 },
  { tool: 'wall', label: 'Parede (W)', icon: BrickWall },
  { tool: 'door', label: 'Porta (D)', icon: DoorOpen },
  { tool: 'window', label: 'Janela (J)', icon: AppWindow },
  { tool: 'room', label: 'Ambiente (A)', icon: SquareDashed },
  { tool: 'dimension', label: 'Cota (M)', icon: Ruler },
  { tool: 'furniture', label: 'Móveis (B)', icon: Sofa },
];

/** Barra de ferramentas à esquerda. Cada ferramenta entra quando estiver implementada. */
export function ToolRail() {
  const active = useUiStore((s) => s.tool);
  const assistantOpen = useUiStore((s) => s.isAssistantOpen);
  return (
    <nav
      aria-label="Ferramentas"
      className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-2"
    >
      {TOOLS.map(({ tool, label, icon }) => (
        <IconButton
          key={tool}
          label={label}
          icon={icon}
          tooltipSide="right"
          pressed={active === tool}
          onClick={() => {
            selectTool(tool);
          }}
        />
      ))}
      <div className="my-1 h-px w-6 bg-line" aria-hidden />
      <ImportImageButton />
      <IconButton
        label="Assistente"
        icon={Sparkles}
        tooltipSide="right"
        pressed={assistantOpen}
        onClick={() => {
          useUiStore.getState().setAssistantOpen(!assistantOpen);
        }}
      />
    </nav>
  );
}
