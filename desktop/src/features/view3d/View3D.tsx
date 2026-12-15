import { Maximize } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { buildScene } from '@/domain/scene3d/scene';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { hasWebGL, Viewer3D } from './viewer';

/**
 * Vista 3D só de leitura (docs/3d.md): a cena é refeita do documento a cada mudança. O three.js
 * vive no `Viewer3D`; aqui só ligamos o documento a ele.
 */
export function View3D() {
  const document = useDocumentStore((s) => s.document);
  const scene = useMemo(() => buildScene(document), [document]);
  const [supported] = useState(hasWebGL);
  const hostRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer3D | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!supported || !host) return;
    let viewer: Viewer3D;
    try {
      viewer = new Viewer3D(host);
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

  return (
    <div className="absolute inset-0">
      <div ref={hostRef} className="absolute inset-0 overflow-hidden" />
      {scene.bounds ? (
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
          <span className="rounded bg-panel/80 px-2 py-1 text-xs text-muted">
            Arraste para girar · botão direito move · roda aproxima
          </span>
        </div>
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
