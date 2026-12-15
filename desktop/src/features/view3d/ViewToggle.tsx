import { Box } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { toggleView } from '@/features/editor/shortcuts/actions';
import { useUiStore } from '@/stores/uiStore';

/** Botão da barra superior que alterna entre a planta e a vista 3D (Ctrl+3). */
export function ViewToggle() {
  const is3d = useUiStore((s) => s.view === '3d');
  return (
    <IconButton
      label={is3d ? 'Voltar à planta (Ctrl+3)' : 'Vista 3D (Ctrl+3)'}
      icon={Box}
      pressed={is3d}
      onClick={toggleView}
    />
  );
}
