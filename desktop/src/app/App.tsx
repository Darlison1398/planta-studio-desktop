import { useAppVersion } from './useAppVersion';

export function App() {
  const version = useAppVersion();

  return (
    <main className="splash">
      <h1>Planta Studio</h1>
      <p className="runtime">
        {version.status === 'loading' && 'Conectando ao runtime Tauri…'}
        {version.status === 'browser' && 'Executando no navegador (sem runtime Tauri)'}
        {version.status === 'ready' && `Runtime Tauri ativo · v${version.version}`}
        {version.status === 'error' && `Erro ao consultar o Tauri: ${version.message}`}
      </p>
    </main>
  );
}
