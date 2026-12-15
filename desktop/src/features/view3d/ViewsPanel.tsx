import { Camera, Footprints, Orbit, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { PanelEmptyState } from '@/components/ui/Panel';
import { viewChanged, viewRemoved, viewSaved, type Command } from '@/domain/commands/commands';
import { createId } from '@/domain/model/primitives';
import { nextViewName, type SavedView } from '@/domain/model/views';
import { WallError } from '@/domain/walls/errors';
import { RenameInput } from '@/features/layers/RenameInput';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import type { CameraView } from './viewer';

function run(command: Command): string | null {
  try {
    useDocumentStore.getState().execute(command);
    return null;
  } catch (error) {
    if (error instanceof WallError) return error.message;
    throw error;
  }
}

function runOrNotify(command: Command) {
  const error = run(command);
  if (error) {
    useNotificationStore.getState().notify({ kind: 'error', title: 'Vistas', description: error });
  }
}

/**
 * Vistas 3D salvas no projeto (docs/3d.md): salvar a câmera atual, ir até uma vista, renomear,
 * atualizar com a câmera atual e apagar. Tudo desfazível.
 */
export function ViewsPanel({
  current,
  onGo,
}: {
  /** Lê a câmera atual (órbita ou caminhada). */
  current: () => CameraView | null;
  onGo: (view: SavedView) => void;
}) {
  const views = useDocumentStore((s) => s.document.views);
  const [renaming, setRenaming] = useState<string | null>(null);

  const save = () => {
    const camera = current();
    if (!camera) return;
    runOrNotify(viewSaved({ id: createId(), name: nextViewName(views), ...camera }));
  };

  return (
    <section
      aria-label="Vistas"
      className="absolute top-2 right-2 z-10 flex max-h-[calc(100%-1rem)] w-60 flex-col rounded border border-line bg-panel/95 shadow-lg"
    >
      <h2 className="flex h-8 shrink-0 items-center px-3 text-[11px] font-semibold tracking-wide text-muted uppercase">
        Vistas
      </h2>
      <div className="min-h-0 flex-1 overflow-auto px-2">
        {views.length === 0 ? (
          <PanelEmptyState>Nenhuma vista salva.</PanelEmptyState>
        ) : (
          <ul aria-label="Vistas salvas" className="flex flex-col">
            {views.map((view) => (
              <li
                key={view.id}
                aria-label={`Vista ${view.name}`}
                className="group flex h-7 items-center gap-1 rounded px-1 hover:bg-hover"
              >
                {view.mode === 'walk' ? (
                  <Footprints size={13} aria-label="Caminhada" className="shrink-0 text-muted" />
                ) : (
                  <Orbit size={13} aria-label="Órbita" className="shrink-0 text-muted" />
                )}
                {renaming === view.id ? (
                  <RenameInput
                    label={`Novo nome da vista ${view.name}`}
                    initial={view.name}
                    onClose={() => {
                      setRenaming(null);
                    }}
                    onCommit={(name) => run(viewChanged(view.id, { name }, 'Renomear vista'))}
                  />
                ) : (
                  <button
                    type="button"
                    title={`Ir para ${view.name}`}
                    className="min-w-0 flex-1 truncate text-left text-xs"
                    onClick={() => {
                      onGo(view);
                    }}
                  >
                    {view.name}
                  </button>
                )}
                <div className="flex shrink-0 opacity-60 group-hover:opacity-100">
                  <IconButton
                    compact
                    label={`Renomear ${view.name}`}
                    icon={Pencil}
                    onClick={() => {
                      setRenaming(view.id);
                    }}
                  />
                  <IconButton
                    compact
                    label={`Atualizar ${view.name} com a câmera atual`}
                    icon={RefreshCw}
                    onClick={() => {
                      const camera = current();
                      if (camera)
                        runOrNotify(viewChanged(view.id, camera, `Atualizar vista ${view.name}`));
                    }}
                  />
                  <IconButton
                    compact
                    label={`Apagar ${view.name}`}
                    icon={Trash2}
                    onClick={() => {
                      runOrNotify(viewRemoved(view.id, view.name));
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="p-2">
        <Button icon={Camera} className="w-full justify-center" onClick={save}>
          Salvar vista atual
        </Button>
      </div>
    </section>
  );
}
