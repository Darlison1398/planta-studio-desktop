import type { KonvaEventObject } from 'konva/lib/Node';
import { useState } from 'react';
import { rectFromCorners, type Rect } from '@/domain/geometry/bounds';
import { selectableElementsInRect } from '@/domain/model/queries';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { screenToDocument } from '../viewport/viewport';

/** Abaixo disso (px), o gesto conta como clique no vazio, não como retângulo. */
const MIN_DRAG_PX = 3;

/**
 * Seleção por retângulo: arrastar no vazio (ou sobre um ambiente) seleciona tudo o que o retângulo
 * tocar. Clique no vazio limpa a seleção; clique num ambiente o seleciona; Shift acrescenta.
 * Devolve o retângulo em px de tela para desenho.
 */
export function useMarqueeSelection() {
  const [marquee, setMarquee] = useState<Rect | null>(null);

  const onStagePointerDown = (e: KonvaEventObject<PointerEvent>) => {
    const stage = e.target.getStage();
    // Ambientes (pisos) se comportam como o vazio: arrastar faz retângulo, clicar seleciona.
    const room = e.target.name() === 'room' ? e.target.id() : null;
    if (!stage || (e.target !== stage && !room) || e.evt.button !== 0) return;

    const additive = e.evt.shiftKey;
    if (!additive) useSelectionStore.getState().clear();

    const box = stage.container().getBoundingClientRect();
    const local = (ev: PointerEvent) => ({ x: ev.clientX - box.left, y: ev.clientY - box.top });
    const start = local(e.evt);

    const onMove = (ev: PointerEvent) => {
      setMarquee(rectFromCorners(start, local(ev)));
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setMarquee(null);

      const end = local(ev);
      if (Math.abs(end.x - start.x) < MIN_DRAG_PX && Math.abs(end.y - start.y) < MIN_DRAG_PX) {
        if (room) {
          if (additive) useSelectionStore.getState().toggle(room);
          else useSelectionStore.getState().setSelection([room]);
        }
        return;
      }
      const { viewport } = useViewportStore.getState();
      const docRect = rectFromCorners(
        screenToDocument(start, viewport),
        screenToDocument(end, viewport),
      );
      const ids = selectableElementsInRect(useDocumentStore.getState().document, docRect);
      const selection = useSelectionStore.getState();
      if (additive) selection.add(ids);
      else selection.setSelection(ids);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return { marquee, onStagePointerDown };
}
