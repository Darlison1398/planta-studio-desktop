import { ChevronLeft, ChevronRight, X } from 'lucide-react';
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
  viewImageSize,
  viewPageOps,
  type SheetInfo,
  type SheetOptions,
} from '@/domain/export/sheet';
import type { ProjectDocument } from '@/domain/model/document';
import { saveImage } from '@/features/export/exportImage';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { IconButton } from '@/components/ui/IconButton';
import { renderViewImages } from '@/features/view3d/renderViews';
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
  const [images, setImages] = useState<Record<string, string | undefined>>({});
  const [viewError, setViewError] = useState<string | null>(null);
  /** Página da prévia: 0 = planta, 1… = vistas. */
  const [pageIndex, setPageIndex] = useState(0);

  const plan = useMemo(
    () => (open ? planSheet(document, options) : null),
    [open, document, options],
  );
  const views = useMemo(() => sheetViews(document, options), [document, options]);
  const pageCount = 1 + views.length;
  const index = Math.min(pageIndex, pageCount - 1);
  const pageView = index > 0 ? (views[index - 1] ?? null) : null;
  const ops = useMemo(() => {
    if (!plan?.ok) return [];
    const info = sheetInfo(document, options);
    return pageView
      ? viewPageOps(options, pageView, index + 1, info)
      : sheetOps(plan, options, info);
  }, [plan, options, document, pageView, index]);
  const problem = plan ? sheetProblem(plan, options) : null;

  // Imagem da página mostrada: a planta, ou a vista 3D gerada fora da tela (em baixa resolução).
  useEffect(() => {
    if (!plan?.ok) return;
    let cancelled = false;
    let created: string | null = null;
    const key = pageView?.id ?? 'plan';
    const timer = setTimeout(() => {
      const bytes: Promise<Uint8Array<ArrayBuffer>> = pageView
        ? (() => {
            const size = viewImageSize(options, PREVIEW_DPI);
            const [image] = renderViewImages(
              document,
              [pageView],
              size.widthPx,
              size.heightPx,
              options.viewBackdrop,
            );
            return image ? Promise.resolve(image) : Promise.reject(new Error('Sem imagem'));
          })()
        : renderSheetPlan(document, plan, options, PREVIEW_DPI).then((r) => r.bytes);
      bytes
        .then((data) => {
          if (cancelled) return;
          created = URL.createObjectURL(new Blob([data]));
          setViewError(null);
          setImages({ [key]: created });
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setViewError(error instanceof Error ? error.message : 'Falha na prévia');
        });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (created) URL.revokeObjectURL(created);
    };
  }, [plan, document, options, pageView]);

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
                  <SheetPreview page={plan.layout.page} ops={ops} images={images} />
                ) : null}
              </div>
              {plan?.ok && pageCount > 1 && (
                <div className="flex items-center justify-center gap-2 text-xs">
                  <IconButton
                    label="Página anterior"
                    icon={ChevronLeft}
                    disabled={index === 0}
                    onClick={() => {
                      setPageIndex(index - 1);
                    }}
                  />
                  <span aria-live="polite" className="min-w-40 text-center tabular-nums">
                    Página {index + 1} de {pageCount} · {pageView ? pageView.name : 'Planta'}
                  </span>
                  <IconButton
                    label="Próxima página"
                    icon={ChevronRight}
                    disabled={index >= pageCount - 1}
                    onClick={() => {
                      setPageIndex(index + 1);
                    }}
                  />
                </div>
              )}
              {viewError && pageView && (
                <p role="alert" className="text-xs text-red-400">
                  {viewError}
                </p>
              )}
              <p className="text-xs text-muted">{pagesText(views.length)}</p>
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
