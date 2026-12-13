import { getVersion } from '@tauri-apps/api/app';
import { isTauri } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';

export type AppVersionState =
  | { status: 'loading' }
  | { status: 'browser' }
  | { status: 'ready'; version: string }
  | { status: 'error'; message: string };

/** Lê a versão do app pelo Tauri; no navegador comum (npm run dev:web) informa que não há runtime nativo. */
export function useAppVersion(): AppVersionState {
  const [state, setState] = useState<AppVersionState>(() =>
    isTauri() ? { status: 'loading' } : { status: 'browser' },
  );

  useEffect(() => {
    if (!isTauri()) return;
    getVersion()
      .then((version) => {
        setState({ status: 'ready', version });
      })
      .catch((error: unknown) => {
        setState({ status: 'error', message: String(error) });
      });
  }, []);

  return state;
}
