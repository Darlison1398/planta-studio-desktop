import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState, type ReactNode } from 'react';
import {
  exportArea,
  exportLayout,
  EXPORT_SIZES,
  type ExportOptions,
  type ExportSize,
} from '@/domain/export/layout';
import { Button } from '@/components/ui/Button';
import { useDocumentStore } from '@/stores/documentStore';
import { exportPlanImage } from './exportImage';
import { useExportStore } from './exportStore';
import { renderPlan } from './renderPlan';

const PREVIEW_PX = 360;
const SIZE_LABELS: Record<ExportSize, string> = {
  medium: 'Médio',
  large: 'Grande',
  xlarge: 'Muito grande',
};

function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
        {legend}
      </legend>
      {options.map((o) => (
        <label key={o.value} className="flex items-center gap-2 text-xs">
          <input
            type="radio"
            name={legend}
            checked={value === o.value}
            onChange={() => {
              onChange(o.value);
            }}
            className="accent-accent"
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
        className="accent-accent"
      />
      {label}
    </label>
  );
}

/** Prévia pequena, gerada com as mesmas opções (a cada mudança). */
function Preview({ options }: { options: ExportOptions }) {
  const document = useDocumentStore((s) => s.document);
  const [url, setUrl] = useState<string | null>(null);
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let created: string | null = null;
    const timer = setTimeout(() => {
      if (!exportArea(document, options)) {
        setEmpty(true);
        setUrl(null);
        return;
      }
      setEmpty(false);
      void renderPlan(document, { ...options, format: 'png' }, PREVIEW_PX).then(({ bytes }) => {
        if (cancelled) return;
        created = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
        setUrl(created);
      });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (created) URL.revokeObjectURL(created);
    };
  }, [document, options]);

  return (
    <div className="flex h-[260px] w-[360px] items-center justify-center rounded border border-line bg-canvas">
      {empty ? (
        <p className="text-xs text-muted">O desenho está vazio.</p>
      ) : url ? (
        <img src={url} alt="Prévia da exportação" className="max-h-full max-w-full" />
      ) : (
        <p className="text-xs text-muted">Gerando prévia…</p>
      )}
    </div>
  );
}

/** Diálogo "Exportar imagem": opções, prévia e Exportar (abre o "Salvar como"). */
export function ExportDialog() {
  const { open, options, setOpen, setOptions } = useExportStore();
  const document = useDocumentStore((s) => s.document);
  const [busy, setBusy] = useState(false);
  const area = open ? exportArea(document, options) : null;
  const dims = (size: ExportSize) => {
    if (!area) return `${String(EXPORT_SIZES[size])} px`;
    const l = exportLayout(area, size);
    return `${String(l.widthPx)} × ${String(l.heightPx)} px`;
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-panel p-5 shadow-2xl outline-none">
          <div className="mb-3 flex items-center justify-between">
            <Dialog.Title className="text-sm font-semibold">Exportar imagem</Dialog.Title>
            <Dialog.Close aria-label="Fechar" className="text-muted hover:text-fg">
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mb-4 text-xs text-muted">
            Todo o desenho visível (camadas ocultas não saem), com margem.
          </Dialog.Description>
          <div className="flex gap-5">
            <div className="w-56 shrink-0 space-y-4">
              <Choice
                legend="Formato"
                value={options.format}
                options={[
                  { value: 'png', label: 'PNG' },
                  { value: 'jpeg', label: 'JPG (fundo branco)' },
                ]}
                onChange={(format) => {
                  setOptions(format === 'jpeg' ? { format, theme: 'print' } : { format });
                }}
              />
              <Choice
                legend="Tamanho"
                value={options.size}
                options={(Object.keys(SIZE_LABELS) as ExportSize[]).map((size) => ({
                  value: size,
                  label: (
                    <span>
                      {SIZE_LABELS[size]}{' '}
                      <span className="text-muted tabular-nums">{dims(size)}</span>
                    </span>
                  ),
                }))}
                onChange={(size) => {
                  setOptions({ size });
                }}
              />
              <Choice
                legend="Aparência"
                value={options.theme}
                options={[
                  { value: 'print', label: 'Impressão (fundo branco)' },
                  ...(options.format === 'png'
                    ? [{ value: 'editor' as const, label: 'Como no editor' }]
                    : []),
                ]}
                onChange={(theme) => {
                  setOptions({ theme });
                }}
              />
              <fieldset className="space-y-1">
                <legend className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Incluir
                </legend>
                <Check
                  label="Imagens de referência"
                  checked={options.images}
                  onChange={(images) => {
                    setOptions({ images });
                  }}
                />
                <Check
                  label="Cotas"
                  checked={options.dimensions}
                  onChange={(dimensions) => {
                    setOptions({ dimensions });
                  }}
                />
                <Check
                  label="Nomes dos ambientes"
                  checked={options.roomLabels}
                  onChange={(roomLabels) => {
                    setOptions({ roomLabels });
                  }}
                />
                <Check
                  label="Grade"
                  checked={options.grid}
                  onChange={(grid) => {
                    setOptions({ grid });
                  }}
                />
              </fieldset>
            </div>
            {open && <Preview options={options} />}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close asChild>
              <Button>Cancelar</Button>
            </Dialog.Close>
            <Button
              variant="primary"
              disabled={busy || !area}
              onClick={() => {
                setBusy(true);
                void exportPlanImage().then((saved) => {
                  setBusy(false);
                  if (saved) setOpen(false);
                });
              }}
            >
              {busy ? 'Exportando…' : 'Exportar…'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
