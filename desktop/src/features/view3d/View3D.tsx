import { Footprints, ImageDown, Maximize, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import type { ViewMode } from '@/domain/model/views';
import { buildScene } from '@/domain/scene3d/scene';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { Export3DDialog } from './Export3DDialog';
import { useExport3DStore } from './export3dStore';
import { RenderDialog } from './RenderDialog';
import { useRenderStore } from './renderStore';
import { hasWebGL, Viewer3D } from './viewer';
import { ViewsPanel } from './ViewsPanel';

/**
 * Vista 3D só de leitura (docs/3d.md): a cena é refeita do documento a cada mudança. O three.js
 * vive no `Viewer3D`; aqui ligamos o documento a ele e mostramos os controles.
 */
export function View3D() {
  const document = useDocumentStore((s) => s.document);
  const scene = useMemo(() => buildScene(document), [document]);
  const [supported] = useState(hasWebGL);
  const hostRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer3D | null>(null);
  const [mode, setMode] = useState<ViewMode>('orbit');
  const [mouseLocked, setMouseLocked] = useState(false);
  const getViewer = useCallback(() => viewerRef.current, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!supported || !host) return;
    let viewer: Viewer3D;
    try {
      viewer = new Viewer3D(host, {
        onModeChange: (next, locked) => {
          setMode(next);
          setMouseLocked(locked);
        },
      });
    } catch (error) {
      useNotificationStore.getState().notify({
        kind: 'error',
        title: 'Não foi possível iniciar a vista 3D',
        description: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    viewerRef.current = viewer;
    return () => {
      viewer.dispose();
      viewerRef.current = null;
    };
  }, [supported]);

  // Declarado depois: no primeiro render, o visualizador já existe quando a cena chega.
  useEffect(() => {
    viewerRef.current?.setScene(scene);
  }, [scene]);

  if (!supported) {
    return <Message>Não foi possível abrir a vista 3D: este sistema não ofereceu WebGL.</Message>;
  }

  const walking = mode === 'walk';

  return (
    <div className="absolute inset-0">
      <div ref={hostRef} className="absolute inset-0 overflow-hidden" />
      {scene.bounds ? (
        <>
          <div
            role="toolbar"
            aria-label="Vista 3D"
            className="absolute top-2 left-2 flex items-center gap-2"
          >
            <Button
              icon={Maximize}
              onClick={() => {
                viewerRef.current?.frame();
              }}
            >
              Enquadrar
            </Button>
            <Button
              icon={Footprints}
              aria-pressed={walking}
              className="aria-pressed:bg-accent/20"
              onClick={(e) => {
                // Tira o foco do botão: Espaço/Enter não devem acioná-lo de novo durante a caminhada.
                e.currentTarget.blur();
                const viewer = viewerRef.current;
                if (!viewer) return;
                if (viewer.mode === 'walk') viewer.exitWalk();
                else viewer.enterWalk();
              }}
            >
              Caminhar
            </Button>
            <Button
              icon={ImageDown}
              onClick={() => {
                useExport3DStore.getState().setOpen(true);
              }}
            >
              Exportar imagem
            </Button>
            <Button
              icon={Sparkles}
              onClick={() => {
                useRenderStore.getState().setOpen(true);
              }}
            >
              Render realista
            </Button>
            {!walking && (
              <span className="rounded bg-panel/80 px-2 py-1 text-xs text-muted">
                Arraste para girar · botão direito move · roda aproxima
              </span>
            )}
          </div>
          {walking && (
            <p
              role="status"
              aria-label="Controles da caminhada"
              className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded bg-panel/85 px-3 py-1.5 text-xs text-fg"
            >
              W A S D ou setas: andar · Shift: correr ·{' '}
              {mouseLocked
                ? 'mouse: olhar · Esc solta o mouse'
                : 'clique (ou arraste) para olhar · Esc sai'}
            </p>
          )}
          <Export3DDialog viewer={getViewer} />
          <RenderDialog viewer={getViewer} />
          <ViewsPanel
            current={() => viewerRef.current?.currentView() ?? null}
            onGo={(view) => {
              viewerRef.current?.applyView(view);
            }}
          />
        </>
      ) : (
        <Message>Nada para mostrar em 3D: desenhe paredes ou ambientes na planta.</Message>
      )}
    </div>
  );
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
      <p role="status" className="max-w-sm text-center text-muted">
        {children}
      </p>
    </div>
  );
}
