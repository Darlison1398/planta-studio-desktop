import { useEffect } from 'react';
import { isTextInput } from '@/lib/dom';
import { useDocumentStore } from '@/stores/documentStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from '@/stores/viewportStore';
import {
  commitTypedLength,
  finishWallChain,
  repairWallChain,
  setLengthText,
  setModifiers,
  useWallToolStore,
} from './wallTool';

const LENGTH_CHAR = /^[0-9.,]$/;
const UNIT_CHAR = /^[mc ]$/i;

function consume(e: KeyboardEvent) {
  e.preventDefault();
  e.stopPropagation();
}

/**
 * Teclado da ferramenta Parede durante uma sequência. Escuta na fase de captura para agir antes
 * dos atalhos gerais: números começam um comprimento digitado; Enter e Esc terminam. Com Ctrl,
 * a tecla segue para os atalhos (Ctrl+Z desfaz a última parede).
 */
export function useWallTool() {
  const tool = useUiStore((s) => s.tool);

  useEffect(() => {
    if (tool !== 'wall') {
      finishWallChain();
      return;
    }
    const trackModifiers = (e: KeyboardEvent | PointerEvent) => {
      setModifiers({ shift: e.shiftKey, alt: e.altKey });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      trackModifiers(e);
      const { anchor, lengthText } = useWallToolStore.getState();
      if (!anchor || isTextInput(e.target, e.key) || e.ctrlKey || e.metaKey) return;
      if (lengthText !== null) {
        if (LENGTH_CHAR.test(e.key) || UNIT_CHAR.test(e.key)) setLengthText(lengthText + e.key);
        else if (e.key === 'Backspace') setLengthText(lengthText.slice(0, -1) || null);
        else if (e.key === 'Enter') commitTypedLength(useViewportStore.getState().cursor);
        else if (e.key === 'Escape') setLengthText(null);
        else return;
        consume(e);
        return;
      }
      if (LENGTH_CHAR.test(e.key)) {
        setLengthText(e.key);
        consume(e);
      } else if (e.key === 'Enter' || e.key === 'Escape') {
        finishWallChain();
        consume(e);
      }
    };
    const unsubscribe = useDocumentStore.subscribe((state, previous) => {
      if (state.document !== previous.document) repairWallChain();
    });
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('keyup', trackModifiers);
    window.addEventListener('pointermove', trackModifiers);
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', trackModifiers);
      window.removeEventListener('pointermove', trackModifiers);
      unsubscribe();
      finishWallChain();
    };
  }, [tool]);
}
