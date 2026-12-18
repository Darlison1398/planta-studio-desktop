import { useEffect } from 'react';
import { isTextInput } from '@/lib/dom';
import { editorActions, isActionEnabled } from './actions';
import { matchesCombo } from './keys';

/**
 * Um único ouvinte de teclado para todas as ações do editor (ver actions.ts).
 * Dentro de campos de texto, o teclado é do campo (exceto ações com `inTextInput`, como Ctrl+S);
 * num rádio ou caixa de marcar, só as setas e o espaço (lib/dom.ts).
 */
export function useEditorShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = editorActions.find((a) => a.keys.some((combo) => matchesCombo(e, combo)));
      if (!action) return;
      if (isTextInput(e.target, e.key) && !action.inTextInput) return;
      e.preventDefault();
      if (e.repeat && !action.repeat) return;
      if (isActionEnabled(action)) action.run(e);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
