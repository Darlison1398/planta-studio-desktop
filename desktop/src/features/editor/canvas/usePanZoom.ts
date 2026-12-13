import { type RefObject, useEffect } from 'react';
import { useViewportStore } from '@/stores/viewportStore';
import { screenToDocument, wheelZoomFactor } from '../viewport/viewport';

const MIDDLE_BUTTON = 1;
const LEFT_BUTTON = 0;

function isTextInput(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/**
 * Navegação no canvas:
 * - roda do mouse: zoom em torno do cursor;
 * - botão do meio arrastando, ou Espaço + botão esquerdo: mover a vista (pan).
 * Também mantém a posição do cursor (em mm) atualizada na store.
 */
export function usePanZoom(containerRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const store = useViewportStore.getState;

    let isHovering = false;
    let isSpaceDown = false;
    let pan: { pointerId: number; lastX: number; lastY: number } | null = null;

    const updateCursorStyle = () => {
      el.style.cursor = pan ? 'grabbing' : isSpaceDown ? 'grab' : '';
    };
    const localPoint = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      store().zoomAtPoint(localPoint(e), wheelZoomFactor(e.deltaY, e.deltaMode));
    };

    const onPointerDown = (e: PointerEvent) => {
      const wantsPan = e.button === MIDDLE_BUTTON || (e.button === LEFT_BUTTON && isSpaceDown);
      if (!wantsPan) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      pan = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
      updateCursorStyle();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (pan?.pointerId === e.pointerId) {
        store().panBy(e.clientX - pan.lastX, e.clientY - pan.lastY);
        pan.lastX = e.clientX;
        pan.lastY = e.clientY;
      }
      store().setCursor(screenToDocument(localPoint(e), store().viewport));
    };

    const endPan = (e: PointerEvent) => {
      if (pan?.pointerId !== e.pointerId) return;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      pan = null;
      updateCursorStyle();
    };

    const onPointerEnter = () => {
      isHovering = true;
    };
    const onPointerLeave = () => {
      isHovering = false;
      if (!pan) store().setCursor(null);
    };

    // Impede o autoscroll/colar do botão do meio (comportamento padrão no Linux).
    const preventMiddleDefault = (e: MouseEvent) => {
      if (e.button === MIDDLE_BUTTON) e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isTextInput(e.target)) return;
      // Só intercepta o Espaço com o mouse sobre o canvas, para não bloquear botões focados.
      if (!isHovering && !pan) return;
      e.preventDefault();
      if (!isSpaceDown) {
        isSpaceDown = true;
        updateCursorStyle();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      isSpaceDown = false;
      updateCursorStyle();
    };
    const onWindowBlur = () => {
      isSpaceDown = false;
      pan = null;
      updateCursorStyle();
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', endPan);
    el.addEventListener('pointercancel', endPan);
    el.addEventListener('pointerenter', onPointerEnter);
    el.addEventListener('pointerleave', onPointerLeave);
    el.addEventListener('mousedown', preventMiddleDefault);
    el.addEventListener('auxclick', preventMiddleDefault);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', endPan);
      el.removeEventListener('pointercancel', endPan);
      el.removeEventListener('pointerenter', onPointerEnter);
      el.removeEventListener('pointerleave', onPointerLeave);
      el.removeEventListener('mousedown', preventMiddleDefault);
      el.removeEventListener('auxclick', preventMiddleDefault);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [containerRef]);
}
