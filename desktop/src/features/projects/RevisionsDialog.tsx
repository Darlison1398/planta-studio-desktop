import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import type { RevisionInfo } from '@/domain/persistence/records';
import { formatDateTime, listOpenProjectRevisions, restoreRevision } from './projectActions';

const KIND_LABEL = { manual: 'Salva por você', auto: 'Automática' } as const;

/** Versões salvas do projeto aberto, com a opção de restaurar uma delas. */
export function RevisionsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[80vh] w-[440px] -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border border-line bg-panel p-5 shadow-2xl outline-none">
          <div className="mb-2 flex items-center justify-between">
            <Dialog.Title className="text-sm font-semibold">Versões salvas</Dialog.Title>
            <Dialog.Close aria-label="Fechar" className="text-muted hover:text-fg">
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mb-4 text-xs leading-relaxed text-muted">
            Restaurar traz o desenho daquela versão e o salva como versão nova; nada é apagado. As
            automáticas guardam as 20 mais recentes; as salvas por você ficam todas.
          </Dialog.Description>
          {open && (
            <RevisionList
              onRestored={() => {
                onOpenChange(false);
              }}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function RevisionList({ onRestored }: { onRestored: () => void }) {
  const [revisions, setRevisions] = useState<RevisionInfo[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void listOpenProjectRevisions().then((list) => {
      if (active) setRevisions(list ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  if (revisions === null) return <p className="text-xs text-muted">Carregando versões…</p>;

  return (
    <ul aria-label="Versões" className="-mx-1 min-h-0 overflow-auto">
      {revisions.map((revision, index) => {
        const when = formatDateTime(revision.savedAt);
        return (
          <li
            key={revision.id}
            aria-label={`Versão de ${when}`}
            className="flex items-center justify-between gap-3 rounded px-1 py-1.5 hover:bg-hover/50"
          >
            <span>
              <span className="block text-xs">{when}</span>
              <span className="block text-[11px] text-muted">
                {KIND_LABEL[revision.kind]}
                {index === 0 && ' · mais recente'}
              </span>
            </span>
            {index > 0 && (
              <Button
                disabled={busy}
                aria-label={`Restaurar versão de ${when}`}
                onClick={() => {
                  setBusy(true);
                  void restoreRevision(revision).then((ok) => {
                    setBusy(false);
                    if (ok) onRestored();
                  });
                }}
              >
                Restaurar
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
