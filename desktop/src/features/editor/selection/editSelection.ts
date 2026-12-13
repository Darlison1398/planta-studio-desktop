import { elementsGeometryChanged, elementsRemoved } from '@/domain/commands/commands';
import type { Element } from '@/domain/model/elements';
import type { GeometryChange } from '@/domain/model/operations';
import { describeElements } from '@/domain/model/queries';
import { roundMm } from '@/domain/units/length';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { getSelection } from './useSelection';

const EPSILON_MM = 0.001;

function differs(a: number, b: number) {
  return Math.abs(a - b) > EPSILON_MM;
}

/**
 * Registra no histórico as mudanças de geometria feitas no canvas (arrastar,
 * redimensionar, girar). Ignora elementos que não mudaram; sem mudança, nada é registrado.
 */
export function commitGeometry(
  type: 'ElementMoved' | 'ElementResized' | 'ElementRotated',
  changes: readonly GeometryChange[],
) {
  const { document, execute } = useDocumentStore.getState();
  // Valores vindos do canvas carregam ruído da conversão tela ↔ documento (ex.: 899,9999999999995).
  const rounded = changes.map((c) => ({
    ...c,
    transform: { ...c.transform, x: roundMm(c.transform.x), y: roundMm(c.transform.y) },
    widthMm: roundMm(c.widthMm),
    heightMm: roundMm(c.heightMm),
  }));
  const real = rounded.filter((c) => {
    const el = document.elements[c.id];
    return (
      el &&
      (differs(el.transform.x, c.transform.x) ||
        differs(el.transform.y, c.transform.y) ||
        differs(el.transform.rotationDeg, c.transform.rotationDeg) ||
        differs(el.widthMm, c.widthMm) ||
        differs(el.heightMm, c.heightMm))
    );
  });
  if (real.length === 0) return;
  const elements = real.map((c) => document.elements[c.id]).filter((e): e is Element => !!e);
  execute(elementsGeometryChanged(type, real, describeElements(elements)));
}

/** Apaga os elementos selecionados (uma entrada no histórico) e limpa a seleção. */
export function deleteSelection() {
  const ids = getSelection();
  if (ids.length === 0) return;
  const { document, execute } = useDocumentStore.getState();
  const elements = ids.map((id) => document.elements[id]).filter((e): e is Element => !!e);
  execute(elementsRemoved(ids, describeElements(elements)));
  useSelectionStore.getState().clear();
}
