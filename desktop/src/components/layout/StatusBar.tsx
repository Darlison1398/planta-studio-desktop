import { useAppVersion } from '@/app/useAppVersion';

export function StatusBar() {
  const version = useAppVersion();

  return (
    <footer className="flex h-6 items-center border-t border-line bg-panel px-3 text-[11px] text-muted">
      {version.status === 'loading' && 'Conectando ao runtime…'}
      {version.status === 'browser' && 'Modo navegador (sem recursos nativos)'}
      {version.status === 'ready' && `v${version.version}`}
      {version.status === 'error' && `Erro no runtime: ${version.message}`}
    </footer>
  );
}
