import { Dialog } from 'radix-ui';
import { useId, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { validateProjectName } from '@/domain/persistence/records';

interface ProjectNameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  confirmLabel: string;
  initialName: string;
  /** Devolve se deu certo; em caso de falha a janela continua aberta (o erro já foi notificado). */
  onConfirm: (name: string) => Promise<boolean>;
}

/** Pede o nome de um projeto (criar ou renomear), com a mesma validação do repositório. */
export function ProjectNameDialog({ open, onOpenChange, ...props }: ProjectNameDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-96 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-panel p-5 shadow-2xl outline-none">
          {/* Montado só enquanto aberto: o rascunho recomeça a cada abertura. */}
          {open && (
            <NameForm
              {...props}
              onDone={() => {
                onOpenChange(false);
              }}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function NameForm({
  title,
  confirmLabel,
  initialName,
  onConfirm,
  onDone,
}: Omit<ProjectNameDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const inputId = useId();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: SyntheticEvent) => {
    e.preventDefault();
    const valid = validateProjectName(name);
    if (!valid.ok) {
      setError(valid.error);
      return;
    }
    setBusy(true);
    const ok = await onConfirm(valid.value);
    setBusy(false);
    if (ok) onDone();
  };

  return (
    <form
      onSubmit={(e) => {
        void submit(e);
      }}
    >
      <Dialog.Title className="mb-4 text-sm font-semibold">{title}</Dialog.Title>
      <Dialog.Description className="sr-only">Digite o nome do projeto.</Dialog.Description>
      <label htmlFor={inputId} className="mb-1 block text-xs text-muted">
        Nome do projeto
      </label>
      <input
        id={inputId}
        autoFocus
        value={name}
        maxLength={200}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
        onFocus={(e) => {
          e.currentTarget.select();
        }}
        className="h-8 w-full rounded border border-line bg-canvas px-2 text-sm text-fg outline-none focus:border-accent aria-invalid:border-red-500"
      />
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-400">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Dialog.Close asChild>
          <Button>Cancelar</Button>
        </Dialog.Close>
        <Button type="submit" variant="primary" disabled={busy}>
          {confirmLabel}
        </Button>
      </div>
    </form>
  );
}
