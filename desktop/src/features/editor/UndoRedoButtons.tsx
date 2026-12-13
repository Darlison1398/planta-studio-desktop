import { Redo2, Undo2 } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { useDocumentStore } from '@/stores/documentStore';

/** Botões de desfazer/refazer; o tooltip diz qual operação será desfeita ou refeita. */
export function UndoRedoButtons() {
  const lastDone = useDocumentStore((s) => s.past.at(-1));
  const nextRedo = useDocumentStore((s) => s.future[0]);
  const undo = useDocumentStore((s) => s.undo);
  const redo = useDocumentStore((s) => s.redo);

  return (
    <div className="flex items-center gap-1">
      <IconButton
        label={lastDone ? `Desfazer: ${lastDone.label} (Ctrl+Z)` : 'Nada para desfazer'}
        icon={Undo2}
        disabled={!lastDone}
        onClick={undo}
      />
      <IconButton
        label={nextRedo ? `Refazer: ${nextRedo.label} (Ctrl+Shift+Z)` : 'Nada para refazer'}
        icon={Redo2}
        disabled={!nextRedo}
        onClick={redo}
      />
    </div>
  );
}
