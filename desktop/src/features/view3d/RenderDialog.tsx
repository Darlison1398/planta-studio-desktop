import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Choice } from '@/components/ui/Choice';
import { image3dFileName, image3dSize, type Aspect3D } from '@/domain/export/image3d';
import { RenderError } from '@/domain/ports/RenderService';
import {
  buildRenderPrompt,
  imageKind,
  MAX_DETAILS_CHARS,
  RENDER_INPUT_PX,
  RENDER_STYLES,
  type RenderStyle,
} from '@/domain/render/prompt';
import { saveImage, pixelSize } from '@/features/export/exportImage';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { dataUrlBytes } from './export3dStore';
import { getRenderService, useRenderStore } from './renderStore';
import type { Viewer3D } from './viewer';

const ASPECTS: Aspect3D[] = ['16:9', '4:3', '1:1'];

type Step =
  | { kind: 'setup' }
  | {
      kind: 'confirm';
      image: Uint8Array<ArrayBuffer>;
      imageUrl: string;
      prompt: string;
      size: { widthPx: number; heightPx: number };
      sending: boolean;
      error: string | null;
    }
  | { kind: 'result'; bytes: Uint8Array<ArrayBuffer>; url: string; size: string };

/** PNG/JPEG ficam como vieram; outro formato (WebP) vira PNG para gravar. */
async function savable(bytes: Uint8Array<ArrayBuffer>) {
  const kind = imageKind(bytes);
  const bitmap = await createImageBitmap(new Blob([bytes]));
  const size = { widthPx: bitmap.width, heightPx: bitmap.height };
  if (kind === 'png' || kind === 'jpeg') return { bytes, format: kind, size };
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  return { bytes: dataUrlBytes(canvas.toDataURL('image/png')), format: 'png' as const, size };
}

function KeySection({ onChange }: { onChange: (configured: boolean) => void }) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void getRenderService()
      .keyStatus()
      .then((ok) => {
        if (!alive) return;
        setConfigured(ok);
        onChange(ok);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : 'Falha no chaveiro');
      });
    return () => {
      alive = false;
    };
  }, [onChange]);

  const run = async (action: () => Promise<void>, next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setConfigured(next);
      onChange(next);
      setKey('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha no chaveiro');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Chave da API" className="space-y-1.5 rounded border border-line p-2.5">
      <h3 className="text-[11px] font-semibold tracking-wide text-muted uppercase">
        Chave do Google (Gemini)
      </h3>
      {configured === null && !error ? (
        <p className="text-xs text-muted">Conferindo o chaveiro…</p>
      ) : configured ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs">Chave salva no chaveiro do sistema.</p>
          <Button
            disabled={busy}
            onClick={() => {
              void run(() => getRenderService().clearKey(), false);
            }}
          >
            Remover chave
          </Button>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted">
            Crie uma chave em aistudio.google.com (“Get API key”) e cole aqui. Ela fica no chaveiro
            do sistema e não é salva no projeto.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              aria-label="Chave da API do Google"
              autoComplete="off"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
              }}
              className="h-7 min-w-0 flex-1 rounded border border-line bg-canvas px-2 text-xs"
            />
            <Button
              disabled={busy || key.trim().length === 0}
              onClick={() => {
                void run(() => getRenderService().setKey(key), true);
              }}
            >
              Salvar no chaveiro
            </Button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}

/**
 * Diálogo "Render realista" (docs/render.md): escolhe câmera, proporção e estilo; mostra
 * exatamente o que vai ser enviado e só envia depois da confirmação; mostra e grava o resultado.
 */
export function RenderDialog({ viewer }: { viewer: () => Viewer3D | null }) {
  const { open, options, setOpen, setOptions } = useRenderStore();
  const views = useDocumentStore((s) => s.document.views);
  const [step, setStep] = useState<Step>({ kind: 'setup' });
  const [hasKey, setHasKey] = useState(false);
  const available = getRenderService().available;
  const chosen = views.find((v) => v.id === options.viewId) ?? null;

  // Libera as URLs das imagens ao trocar de passo ou fechar.
  useEffect(() => {
    const url = step.kind === 'confirm' ? step.imageUrl : step.kind === 'result' ? step.url : null;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [step]);

  const close = (next: boolean) => {
    setOpen(next);
    if (!next) setStep({ kind: 'setup' });
  };

  const prepare = () => {
    const v = viewer();
    if (!v) return;
    const size = image3dSize(options.aspect, RENDER_INPUT_PX);
    const mode = chosen?.mode ?? v.mode;
    const image = dataUrlBytes(v.renderImage(size.widthPx, size.heightPx, chosen, 'image/jpeg'));
    setStep({
      kind: 'confirm',
      image,
      imageUrl: URL.createObjectURL(new Blob([image], { type: 'image/jpeg' })),
      prompt: buildRenderPrompt(mode, options.style, options.details),
      size,
      sending: false,
      error: null,
    });
  };

  const send = async (current: Extract<Step, { kind: 'confirm' }>) => {
    setStep({ ...current, sending: true, error: null });
    try {
      const bytes = await getRenderService().render({
        image: current.image,
        mime: 'image/jpeg',
        prompt: current.prompt,
        model: options.model.trim(),
      });
      const { size } = await savable(bytes);
      setStep({
        kind: 'result',
        bytes,
        url: URL.createObjectURL(new Blob([bytes])),
        size: pixelSize(size.widthPx, size.heightPx),
      });
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      const message = e instanceof RenderError ? e.message : `Falha ao gerar: ${e.message}`;
      setStep({ ...current, sending: false, error: message });
    }
  };

  const saveResult = async (bytes: Uint8Array<ArrayBuffer>) => {
    try {
      const out = await savable(bytes);
      const name = useProjectStore.getState().project?.name ?? 'planta';
      const fileName = image3dFileName(name, `Render ${chosen?.name ?? '3D'}`, out.format);
      await saveImage(
        out.bytes,
        fileName,
        out.format,
        pixelSize(out.size.widthPx, out.size.heightPx),
      );
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      useNotificationStore
        .getState()
        .notify({ kind: 'error', title: 'Não foi possível salvar', description: e.message });
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={close}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[720px] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-panel p-5 shadow-2xl outline-none">
          <div className="mb-3 flex items-center justify-between">
            <Dialog.Title className="text-sm font-semibold">
              {step.kind === 'confirm'
                ? 'Confirmar envio ao Google'
                : step.kind === 'result'
                  ? 'Render realista pronto'
                  : 'Render realista'}
            </Dialog.Title>
            <Dialog.Close aria-label="Fechar" className="text-muted hover:text-fg">
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mb-4 text-xs text-muted">
            Uma imagem da vista 3D vai para a IA do Google (Gemini), que devolve uma versão com
            aparência de foto. Nada é enviado sem a sua confirmação.
          </Dialog.Description>

          {!available ? (
            <p role="alert" className="text-xs">
              O render realista funciona só no aplicativo.
            </p>
          ) : step.kind === 'setup' ? (
            <div className="space-y-4">
              <KeySection onChange={setHasKey} />
              <div className="flex gap-5">
                <div className="w-56 shrink-0 space-y-4">
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-semibold tracking-wide text-muted uppercase">
                      Câmera
                    </span>
                    <select
                      aria-label="Câmera"
                      value={chosen?.id ?? ''}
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
                    legend="Proporção"
                    value={options.aspect}
                    options={ASPECTS.map((aspect) => ({ value: aspect, label: aspect }))}
                    onChange={(aspect) => {
                      setOptions({ aspect });
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-4">
                  <Choice
                    legend="Estilo"
                    value={options.style}
                    options={(Object.keys(RENDER_STYLES) as RenderStyle[]).map((style) => ({
                      value: style,
                      label: RENDER_STYLES[style].label,
                    }))}
                    onChange={(style) => {
                      setOptions({ style });
                    }}
                  />
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-semibold tracking-wide text-muted uppercase">
                      Detalhes (opcional)
                    </span>
                    <textarea
                      aria-label="Detalhes"
                      rows={3}
                      maxLength={MAX_DETAILS_CHARS}
                      placeholder="Ex.: piso de porcelanato cinza, sofá verde, fim de tarde"
                      value={options.details}
                      onChange={(e) => {
                        setOptions({ details: e.target.value });
                      }}
                      className="w-full rounded border border-line bg-canvas px-2 py-1 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-semibold tracking-wide text-muted uppercase">
                      Modelo do Google
                    </span>
                    <input
                      aria-label="Modelo"
                      value={options.model}
                      onChange={(e) => {
                        setOptions({ model: e.target.value });
                      }}
                      className="h-7 w-full rounded border border-line bg-canvas px-2 font-mono text-xs"
                    />
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Dialog.Close asChild>
                  <Button>Cancelar</Button>
                </Dialog.Close>
                <Button
                  variant="primary"
                  disabled={!hasKey || !options.model.trim()}
                  onClick={prepare}
                >
                  Continuar…
                </Button>
              </div>
            </div>
          ) : step.kind === 'confirm' ? (
            <div className="space-y-3">
              <div className="flex gap-4">
                <img
                  src={step.imageUrl}
                  alt="Imagem que será enviada"
                  className="max-h-[220px] w-[320px] shrink-0 rounded border border-line object-contain"
                />
                <div className="min-w-0 flex-1 space-y-2 text-xs">
                  <p>
                    <span className="text-muted">Destino:</span> Google Gemini, modelo{' '}
                    <code>{options.model.trim()}</code>
                  </p>
                  <p>
                    <span className="text-muted">Imagem:</span>{' '}
                    {pixelSize(step.size.widthPx, step.size.heightPx)}, JPEG,{' '}
                    {Math.ceil(step.image.length / 1024)} KB
                  </p>
                  <p className="text-muted">
                    A imagem e o texto abaixo vão para a API do Google com a sua chave. Pode haver
                    custo, conforme o seu plano; o Google trata os dados pelos termos da API.
                  </p>
                </div>
              </div>
              <figure>
                <figcaption className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  Texto enviado
                </figcaption>
                <blockquote
                  aria-label="Texto enviado"
                  className="rounded border border-line bg-canvas p-2 text-xs whitespace-pre-wrap"
                >
                  {step.prompt}
                </blockquote>
              </figure>
              {step.error && (
                <p role="alert" className="text-xs text-red-400">
                  {step.error}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                {step.sending && (
                  <span role="status" className="mr-auto text-xs text-muted">
                    Gerando… pode levar até um minuto.
                  </span>
                )}
                <Button
                  disabled={step.sending}
                  onClick={() => {
                    setStep({ kind: 'setup' });
                  }}
                >
                  Voltar
                </Button>
                <Button
                  variant="primary"
                  disabled={step.sending}
                  onClick={() => {
                    void send(step);
                  }}
                >
                  {step.error ? 'Tentar de novo' : 'Enviar ao Google'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <img
                src={step.url}
                alt="Render realista"
                className="max-h-[60vh] w-full rounded border border-line object-contain"
              />
              <p className="text-xs text-muted">
                {step.size}. Gerado por IA: confira medidas e detalhes na planta, não na imagem.
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  onClick={() => {
                    setStep({ kind: 'setup' });
                  }}
                >
                  Gerar outra
                </Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    void saveResult(step.bytes);
                  }}
                >
                  Salvar imagem…
                </Button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
