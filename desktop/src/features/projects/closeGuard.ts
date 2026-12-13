import { getCurrentWindow } from '@tauri-apps/api/window';
import { isTauri } from '@tauri-apps/api/core';
import { useNotificationStore } from '@/stores/notificationStore';
import { isDirty } from '@/stores/projectStore';
import { saveProject } from './projectActions';

/**
 * Decide se a janela pode fechar: salva antes se houver alterações. Se salvar falhar, segura
 * a janela e avisa; um segundo pedido de fechar sai mesmo assim (o usuário foi avisado).
 */
export function createCloseDecider(save: () => Promise<boolean> = () => saveProject('auto')) {
  let warned = false;
  return async (): Promise<boolean> => {
    if (!isDirty() || warned) return true;
    if (await save()) return true;
    warned = true;
    useNotificationStore.getState().notify({
      kind: 'error',
      title: 'As alterações não foram salvas',
      description: 'Feche de novo para sair mesmo assim, ou tente salvar com Ctrl+S.',
    });
    return false;
  };
}

/**
 * Instala a proteção ao fechar. No app: intercepta o fechamento da janela e salva antes.
 * No navegador: só dá para pedir confirmação (beforeunload), sem salvar.
 */
export function installCloseGuard(): () => void {
  if (!isTauri()) {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty()) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }
  const canClose = createCloseDecider();
  const unlisten = getCurrentWindow().onCloseRequested(async (event) => {
    if (!(await canClose())) event.preventDefault();
  });
  return () => {
    void unlisten.then((stop) => {
      stop();
    });
  };
}
