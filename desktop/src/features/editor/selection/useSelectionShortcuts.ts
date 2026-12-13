import { useEffect } from 'react';
import { isTextInput } from '@/lib/dom';
import { useSelectionStore } from '@/stores/selectionStore';
import { deleteSelection } from './editSelection';

/** Delete/Backspace apaga a seleção; Esc limpa a seleção. */
export function useSelectionShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInput(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelection();
      } else if (e.key === 'Escape') {
        useSelectionStore.getState().clear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
