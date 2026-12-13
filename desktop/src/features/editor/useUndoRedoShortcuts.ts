import { useEffect } from 'react';
import { isTextInput } from '@/lib/dom';
import { useDocumentStore } from '@/stores/documentStore';

/**
 * Ctrl+Z desfaz; Ctrl+Shift+Z ou Ctrl+Y refaz.
 * Usa a posição da tecla (e.code), então funciona em qualquer layout de teclado.
 * Dentro de campos de texto, o desfazer nativo do campo tem prioridade.
 */
export function useUndoRedoShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || isTextInput(e.target)) return;
      const { undo, redo } = useDocumentStore.getState();
      if (e.code === 'KeyZ') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (e.code === 'KeyY' && !e.shiftKey) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
