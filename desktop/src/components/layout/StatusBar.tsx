import type { ReactNode } from 'react';
import { useAppVersion } from '@/app/useAppVersion';

/** Barra inferior: estado do runtime à esquerda e indicadores da tela atual à direita. */
export function StatusBar({ children }: { children?: ReactNode }) {
  const version = useAppVersion();

  return (
    <footer className="flex h-7 items-center justify-between gap-4 border-t border-line bg-panel px-3 text-[11px] text-muted">
      <span>
        {version.status === 'loading' && 'Conectando ao runtime…'}
        {version.status === 'browser' && 'Modo navegador (sem recursos nativos)'}
        {version.status === 'ready' && `v${version.version}`}
        {version.status === 'error' && `Erro no runtime: ${version.message}`}
      </span>
      <div className="flex items-center gap-4">{children}</div>
    </footer>
  );
}
