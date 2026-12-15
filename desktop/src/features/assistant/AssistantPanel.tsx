import { Play, RotateCw, Square, X } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import type { VisionStatus } from '@/domain/ports/VisionService';
import { useUiStore } from '@/stores/uiStore';
import { refreshVision, startVision, stopVision, useVisionStore } from './visionStore';
import { ObjectRemovalSection } from './ObjectRemovalSection';
import { WallDetectionSection } from './WallDetectionSection';

const DOT: Record<VisionStatus['state'], string> = {
  unavailable: 'bg-muted',
  notInstalled: 'bg-amber-400',
  stopped: 'bg-muted',
  ready: 'bg-emerald-400',
  error: 'bg-red-500',
};

const TITLE: Record<VisionStatus['state'], string> = {
  unavailable: 'Indisponível no navegador',
  notInstalled: 'Serviço não instalado',
  stopped: 'Serviço parado',
  ready: 'Serviço pronto',
  error: 'Erro no serviço',
};

function Details({ status }: { status: VisionStatus }) {
  switch (status.state) {
    case 'unavailable':
      return <p>O assistente de visão funciona só no aplicativo (npm run tauri dev).</p>;
    case 'notInstalled':
      return (
        <div className="space-y-2">
          <p>O ambiente do serviço ainda não foi criado. No terminal, uma vez:</p>
          <pre className="rounded bg-canvas p-2 text-[11px] whitespace-pre-wrap text-fg">
            sudo apt install python3-venv{'\n'}cd desktop{'\n'}npm run vision:setup
          </pre>
          <p>Baixa ~100 MB de bibliotecas (OpenCV). Depois, clique em Verificar de novo.</p>
        </div>
      );
    case 'stopped':
      return <p>Inicie o serviço para usar a detecção. Ele roda só neste computador.</p>;
    case 'ready':
      return (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt>Serviço</dt>
          <dd className="text-fg">planta-vision {status.version}</dd>
          <dt>OpenCV</dt>
          <dd className="text-fg">{status.opencv}</dd>
          <dt>LaMa</dt>
          <dd className="text-fg">{status.lama ? 'instalado' : 'não instalado'}</dd>
        </dl>
      );
    case 'error':
      return (
        <p role="alert" className="break-words text-red-300">
          {status.message}
        </p>
      );
  }
}

/**
 * Painel "Assistente" (docs/vision.md): estado do serviço local de visão, iniciar/parar, e a
 * detecção de paredes com revisão e a remoção de objetos.
 */
export function AssistantPanel() {
  const { status, busy } = useVisionStore();
  const close = () => {
    useUiStore.getState().setAssistantOpen(false);
  };
  useEffect(() => {
    void refreshVision();
  }, []);

  return (
    <aside
      aria-label="Assistente"
      className="absolute inset-y-0 left-0 z-10 flex w-64 flex-col border-r border-line bg-panel shadow-lg"
    >
      <div className="flex h-9 items-center justify-between border-b border-line px-3">
        <h2 className="text-[11px] font-semibold tracking-wide text-muted uppercase">Assistente</h2>
        <IconButton label="Fechar assistente" icon={X} onClick={close} />
      </div>
      <div className="space-y-3 overflow-y-auto p-3 text-xs text-muted">
        <div className="flex items-center gap-2 text-fg" aria-live="polite">
          <span
            aria-hidden
            className={`size-2 rounded-full ${status ? DOT[status.state] : 'bg-muted'}`}
          />
          <span>{busy ? 'Aguarde…' : status ? TITLE[status.state] : 'Verificando…'}</span>
        </div>
        {status && !busy && <Details status={status} />}
        <div className="flex flex-col gap-1">
          {status?.state === 'stopped' || status?.state === 'error' ? (
            <Button
              icon={Play}
              variant="primary"
              disabled={busy}
              onClick={() => void startVision()}
            >
              Iniciar serviço
            </Button>
          ) : null}
          {status?.state === 'ready' && (
            <Button icon={Square} disabled={busy} onClick={() => void stopVision()}>
              Parar serviço
            </Button>
          )}
          {status?.state !== 'ready' && status?.state !== 'unavailable' && (
            <Button icon={RotateCw} disabled={busy} onClick={() => void refreshVision()}>
              Verificar de novo
            </Button>
          )}
        </div>
        {status?.state === 'ready' && !busy && (
          <>
            <WallDetectionSection />
            <ObjectRemovalSection />
          </>
        )}
      </div>
    </aside>
  );
}
