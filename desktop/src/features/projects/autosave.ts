import { useDocumentStore } from '@/stores/documentStore';
import { isDirty } from '@/stores/projectStore';
import { saveProject } from './projectActions';

/** Espera depois da última alteração antes de gravar sozinho. */
export const AUTOSAVE_DELAY_MS = 2000;

/**
 * Salvamento automático: cada alteração do documento reinicia a espera; passado
 * AUTOSAVE_DELAY_MS sem alterações, grava uma revisão automática. Devolve a função que para.
 */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = useDocumentStore.subscribe((state, previous) => {
    if (state.document === previous.document) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (isDirty()) void saveProject('auto');
    }, AUTOSAVE_DELAY_MS);
  });
  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}
