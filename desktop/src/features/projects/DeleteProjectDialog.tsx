import { AlertDialog } from 'radix-ui';
import { Button } from '@/components/ui/Button';
import type { ProjectSummary } from '@/domain/persistence/records';

interface DeleteProjectDialogProps {
  project: ProjectSummary | null;
  onCancel: () => void;
  onConfirm: (project: ProjectSummary) => void;
}

/** Excluir não entra no desfazer: pede confirmação explícita. */
export function DeleteProjectDialog({ project, onCancel, onConfirm }: DeleteProjectDialogProps) {
  return (
    <AlertDialog.Root
      open={project !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-96 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-panel p-5 shadow-2xl outline-none">
          <AlertDialog.Title className="mb-2 text-sm font-semibold">
            Excluir “{project?.name}”?
          </AlertDialog.Title>
          <AlertDialog.Description className="text-xs leading-relaxed text-muted">
            O projeto, suas versões salvas e as imagens importadas serão apagados do computador. Não
            é possível desfazer.
          </AlertDialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button>Cancelar</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button
                variant="danger"
                onClick={() => {
                  if (project) onConfirm(project);
                }}
              >
                Excluir
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
