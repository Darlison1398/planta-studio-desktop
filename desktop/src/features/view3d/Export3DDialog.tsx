import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Choice } from '@/components/ui/Choice';
import {
  image3dFileName,
  image3dSize,
  SIZE3D_PX,
  type Aspect3D,
  type Size3D,
} from '@/domain/export/image3d';
import { buildRenderPrompt, RENDER_STYLES, type RenderStyle } from '@/domain/render/prompt';
import { pixelSize, saveImage } from '@/features/export/exportImage';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { dataUrlBytes, useExport3DStore } from './export3dStore';
import type { CameraView, Viewer3D } from './viewer';

const PREVIEW_PX = 360;
const SIZE_LABELS: Record<Size3D, string> = { fullhd: 'Full HD', '4k': '4K' };
const ASPECTS: Aspect3D[] = ['16:9', '4:3', '1:1'];

/**
 * Diálogo "Exportar imagem 3D" (docs/3d.md): formato, proporção, tamanho e câmera (atual ou uma
 * vista salva), com prévia. Gera a imagem no próprio visualizador e grava pelo "Salvar como".
 */
export function Export3DDialog({ viewer }: { viewer: () => Viewer3D | null }) {
  const { open, options, setOpen, setOptions } = useExport3DStore();
  const views = useDocumentStore((s) => s.document.views);
  const document = useDocumentStore((s) => s.document);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  // Vista escolhida que foi apagada: volta para a câmera atual.
  const chosenView = views.find((v) => v.id === options.viewId) ?? null;
  const chosen: CameraView | null = chosenView;

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      const v = viewer();
      if (!v) return;
      const { widthPx, heightPx } = image3dSize(options.aspect, PREVIEW_PX);
      setPreview(v.renderImage(widthPx, heightPx, chosen, 'image/png'));
    }, 60);
    return () => {
      clearTimeout(timer);
    };
    // O documento entra para refazer a prévia quando a cena muda.
  }, [open, options.aspect, chosen, document, viewer]);

  const copyPrompt = async () => {
    const mode = chosen?.mode ?? viewer()?.mode ?? 'orbit';
    const { notify } = useNotificationStore.getState();
    try {
      await navigator.clipboard.writeText(buildRenderPrompt(mode, options.aiStyle, ''));
      notify({
        kind: 'success',
        title: 'Pedido copiado',
        description: 'Cole no ChatGPT ou no Gemini junto com a imagem exportada.',
      });
    } catch {
      notify({
        kind: 'error',
        title: 'Não foi possível copiar',
        description: 'A área de transferência não está disponível.',
      });
    }
  };

  const exportNow = async () => {
    const v = viewer();
    if (!v) return;
    setBusy(true);
    try {
      const { widthPx, heightPx } = image3dSize(options.aspect, options.size);
      const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
      const bytes = dataUrlBytes(v.renderImage(widthPx, heightPx, chosen, mime));
      const name = useProjectStore.getState().project?.name ?? 'planta';
      const fileName = image3dFileName(name, chosenView?.name ?? null, options.format);
      if (await saveImage(bytes, fileName, options.format, pixelSize(widthPx, heightPx)))
        setOpen(false);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      useNotificationStore
        .getState()
        .notify({ kind: 'error', title: 'Não foi possível exportar', description: error.message });
    } finally {
      setBusy(false);
    }
  };

  const dims = (size: Size3D) => {
    const d = image3dSize(options.aspect, size);
    return `${String(d.widthPx)} × ${String(d.heightPx)} px`;
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setPreview(null);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-panel p-5 shadow-2xl outline-none">
          <div className="mb-3 flex items-center justify-between">
            <Dialog.Title className="text-sm font-semibold">Exportar imagem 3D</Dialog.Title>
            <Dialog.Close aria-label="Fechar" className="text-muted hover:text-fg">
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mb-4 text-xs text-muted">
            A vista 3D como está agora, ou por uma vista salva.
          </Dialog.Description>
          <div className="flex gap-5">
            <div className="w-56 shrink-0 space-y-4">
              <label className="block space-y-1">
                <span className="block text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Câmera
                </span>
                <select
                  aria-label="Câmera"
                  value={chosenView?.id ?? ''}
                  onChange={(e) => {
                    setOptions({ viewId: e.target.value || null });
                  }}
                  className="h-7 w-full rounded border border-line bg-canvas px-1.5 text-xs"
                >
                  <option value="">Câmera atual</option>
                  {views.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <Choice
                legend="Formato"
                value={options.format}
                options={[
                  { value: 'png', label: 'PNG' },
                  { value: 'jpeg', label: 'JPG' },
                ]}
                onChange={(format) => {
                  setOptions({ format });
                }}
              />
              <Choice
                legend="Proporção"
                value={options.aspect}
                options={ASPECTS.map((aspect) => ({ value: aspect, label: aspect }))}
                onChange={(aspect) => {
                  setOptions({ aspect });
                }}
              />
              <Choice
                legend="Tamanho"
                value={options.size}
                options={(Object.keys(SIZE3D_PX) as Size3D[]).map((size) => ({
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
            </div>
            <div className="flex w-[360px] flex-col gap-3">
              <div className="flex h-[260px] items-center justify-center rounded border border-line bg-canvas">
                {preview ? (
                  <img
                    src={preview}
                    alt="Prévia da exportação 3D"
                    className="max-h-full max-w-full"
                  />
                ) : (
                  <p className="text-xs text-muted">Gerando prévia…</p>
                )}
              </div>
              <section
                aria-label="Pedido para IA"
                className="space-y-1.5 rounded border border-line p-2.5"
              >
                <h3 className="text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Pedido para IA (opcional)
                </h3>
                <p className="text-xs text-muted">
                  Para um render realista: exporte a imagem e cole este pedido junto no ChatGPT ou
                  no Gemini. Ele pede para manter paredes, portas, janelas e móveis no lugar.
                </p>
                <div className="flex gap-2">
                  <select
                    aria-label="Estilo do pedido"
                    value={options.aiStyle}
                    onChange={(e) => {
                      setOptions({ aiStyle: e.target.value as RenderStyle });
                    }}
                    className="h-7 min-w-0 flex-1 rounded border border-line bg-canvas px-1.5 text-xs"
                  >
                    {(Object.keys(RENDER_STYLES) as RenderStyle[]).map((style) => (
                      <option key={style} value={style}>
                        {style === 'none' ? 'Sem estilo' : RENDER_STYLES[style].label}
                      </option>
                    ))}
                  </select>
                  <Button
                    onClick={() => {
                      void copyPrompt();
                    }}
                  >
                    Copiar pedido para IA
                  </Button>
                </div>
              </section>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close asChild>
              <Button>Cancelar</Button>
            </Dialog.Close>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => {
                void exportNow();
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
