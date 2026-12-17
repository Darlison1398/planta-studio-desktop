import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Choice } from '@/components/ui/Choice';
import {
  planSheet,
  roomAreas,
  SHEET_SCALES,
  sheetDate,
  sheetFileName,
  sheetOps,
  sheetViews,
  type SheetInfo,
  type SheetOptions,
} from '@/domain/export/sheet';
import type { ProjectDocument } from '@/domain/model/document';
import { saveImage } from '@/features/export/exportImage';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { SheetPreview } from './SheetPreview';
import { buildSheetPdf, renderSheetPlan, sheetProblem } from './sheetPdf';
import { useSheetStore } from './sheetStore';

/** Resolução da planta na prévia (a folha aparece com ~360 px). */
const PREVIEW_DPI = 48;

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

function sheetInfo(doc: ProjectDocument, options: SheetOptions): SheetInfo {
  return {
    projectName: useProjectStore.getState().project?.name ?? 'Planta',
    date: sheetDate(new Date()),
    rooms: roomAreas(doc),
    pages: 1 + sheetViews(doc, options).length,
  };
}

function pagesText(views: number): string {
  if (views === 0) return 'PDF de 1 página: a planta.';
  return `PDF de ${String(1 + views)} páginas: a planta e ${String(views)} ${
    views === 1 ? 'vista 3D' : 'vistas 3D'
  }.`;
}

/**
 * Diálogo "Exportar PDF" (docs/sheet.md): folha, orientação, escala e o que entra, com a
 * prévia da folha. Gera o PDF e grava pelo "Salvar como".
 */
export function SheetDialog() {
  const { open, options, setOpen, setOptions } = useSheetStore();
  const document = useDocumentStore((s) => s.document);
  const [busy, setBusy] = useState(false);
  const [planUrl, setPlanUrl] = useState<string | null>(null);

  const plan = useMemo(
    () => (open ? planSheet(document, options) : null),
    [open, document, options],
  );
  const ops = useMemo(
    () => (plan?.ok ? sheetOps(plan, options, sheetInfo(document, options)) : []),
    [plan, options, document],
  );
  const problem = plan ? sheetProblem(plan, options) : null;

  useEffect(() => {
    if (!plan?.ok) return;
    let cancelled = false;
    let created: string | null = null;
    const timer = setTimeout(() => {
      void renderSheetPlan(document, plan, options, PREVIEW_DPI).then(({ bytes }) => {
        if (cancelled) return;
        created = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
        setPlanUrl(created);
      });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (created) URL.revokeObjectURL(created);
    };
  }, [plan, document, options]);

  const exportNow = async () => {
    setBusy(true);
    try {
      const info = sheetInfo(document, options);
      const { bytes, scale, pages } = await buildSheetPdf(document, options, info);
      const detail = `${options.paper} · 1:${String(scale)} · ${String(pages)} ${
        pages === 1 ? 'página' : 'páginas'
      }`;
      if (await saveImage(bytes, sheetFileName(info.projectName), 'pdf', detail)) setOpen(false);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      useNotificationStore
        .getState()
        .notify({ kind: 'error', title: 'Não foi possível exportar', description: error.message });
    } finally {
      setBusy(false);
    }
  };

  const set = (patch: Partial<SheetOptions>) => {
    setOptions(patch);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-panel p-5 shadow-2xl outline-none">
          <div className="mb-3 flex items-center justify-between">
            <Dialog.Title className="text-sm font-semibold">Exportar PDF</Dialog.Title>
            <Dialog.Close aria-label="Fechar" className="text-muted hover:text-fg">
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mb-4 text-xs text-muted">
            Prancha para imprimir: a planta em escala real, com carimbo e quadro de áreas. Imprima
            em tamanho real (100%, sem “ajustar à página”).
          </Dialog.Description>
          <div className="flex gap-5">
            <div className="w-56 shrink-0 space-y-4">
              <Choice
                legend="Folha"
                value={options.paper}
                options={[
                  { value: 'A4', label: 'A4 (297 × 210 mm)' },
                  { value: 'A3', label: 'A3 (420 × 297 mm)' },
                ]}
                onChange={(paper) => {
                  set({ paper });
                }}
              />
              <Choice
                legend="Orientação"
                value={options.orientation}
                options={[
                  { value: 'landscape', label: 'Deitada' },
                  { value: 'portrait', label: 'Em pé' },
                ]}
                onChange={(orientation) => {
                  set({ orientation });
                }}
              />
              <label className="block space-y-1">
                <span className="block text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Escala
                </span>
                <select
                  aria-label="Escala"
                  value={String(options.scale)}
                  onChange={(e) => {
                    const v = e.target.value;
                    set({ scale: v === 'auto' ? 'auto' : Number(v) });
                  }}
                  className="h-7 w-full rounded border border-line bg-canvas px-1.5 text-xs"
                >
                  <option value="auto">
                    {plan?.ok && options.scale === 'auto'
                      ? `Automática (1:${String(plan.scale)})`
                      : 'Automática (a maior que couber)'}
                  </option>
                  {SHEET_SCALES.map((s) => (
                    <option key={s} value={s}>
                      1:{s}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="space-y-1">
                <legend className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Incluir
                </legend>
                <Check
                  label="Quadro de áreas"
                  checked={options.areaTable}
                  onChange={(areaTable) => {
                    set({ areaTable });
                  }}
                />
                <Check
                  label="Cotas"
                  checked={options.dimensions}
                  onChange={(dimensions) => {
                    set({ dimensions });
                  }}
                />
                <Check
                  label="Nomes e áreas dos ambientes"
                  checked={options.roomLabels}
                  onChange={(roomLabels) => {
                    set({ roomLabels });
                  }}
                />
                <Check
                  label="Imagens de referência"
                  checked={options.images}
                  onChange={(images) => {
                    set({ images });
                  }}
                />
              </fieldset>
              <fieldset className="space-y-1">
                <legend className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Vistas 3D (uma página cada)
                </legend>
                {document.views.length === 0 ? (
                  <p className="text-xs text-muted">
                    Nenhuma vista salva. Salve vistas no painel Vistas da vista 3D.
                  </p>
                ) : (
                  <>
                    <div className="max-h-28 space-y-1 overflow-y-auto">
                      {document.views.map((v) => (
                        <Check
                          key={v.id}
                          label={v.name}
                          checked={!options.excludedViews.includes(v.id)}
                          onChange={(on) => {
                            const rest = options.excludedViews.filter((id) => id !== v.id);
                            set({ excludedViews: on ? rest : [...rest, v.id] });
                          }}
                        />
                      ))}
                    </div>
                    <Choice
                      legend="Fundo das vistas"
                      value={options.viewBackdrop}
                      options={[
                        { value: 'light', label: 'Claro (gasta menos tinta)' },
                        { value: 'dark', label: 'Escuro (como na tela)' },
                      ]}
                      onChange={(viewBackdrop) => {
                        set({ viewBackdrop });
                      }}
                    />
                  </>
                )}
              </fieldset>
            </div>
            <div className="flex w-[400px] flex-col gap-1">
              <div className="flex h-[300px] items-center justify-center rounded border border-line bg-canvas p-2">
                {problem ? (
                  <p role="alert" className="px-4 text-center text-xs text-muted">
                    {problem}
                  </p>
                ) : plan?.ok ? (
                  <SheetPreview page={plan.layout.page} ops={ops} planUrl={planUrl} />
                ) : null}
              </div>
              <p className="text-xs text-muted" aria-live="polite">
                {pagesText(sheetViews(document, options).length)}
              </p>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close asChild>
              <Button>Cancelar</Button>
            </Dialog.Close>
            <Button
              variant="primary"
              disabled={busy || !plan?.ok}
              onClick={() => {
                void exportNow();
              }}
            >
              {busy ? 'Exportando…' : 'Exportar PDF…'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
