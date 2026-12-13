import {
  elementsDuplicated,
  elementsGeometryChanged,
  elementsRemoved,
  elementsReordered,
  furnitureMirrored,
  openingsFlipped,
} from '@/domain/commands/commands';
import { isTransformable, type Element, type TransformableElement } from '@/domain/model/elements';
import type { GeometryChange } from '@/domain/model/operations';
import { canReorder, describeElements } from '@/domain/model/queries';
import { roundMm } from '@/domain/units/length';
import { useDocumentStore } from '@/stores/documentStore';
import { useSelectionStore } from '@/stores/selectionStore';
import { getSelection } from './useSelection';
import { commitSelectionMove, selectionHasWalls } from './wallEditing';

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
      isTransformable(el) &&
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

/** Seleção que pode ser movida, girada e duplicada como caixa (hoje: imagens). */
function selectedElements(): TransformableElement[] {
  const { elements } = useDocumentStore.getState().document;
  return getSelection()
    .map((id) => elements[id])
    .filter((e): e is TransformableElement => !!e && isTransformable(e));
}

/** Todos os elementos selecionados. */
function allSelected(): Element[] {
  const { elements } = useDocumentStore.getState().document;
  return getSelection()
    .map((id) => elements[id])
    .filter((e): e is Element => !!e);
}

/** Duplica a seleção deslocada um passo da grade e seleciona as cópias. */
export function duplicateSelection() {
  const elements = allSelected();
  if (elements.length === 0) return;
  const { document, execute } = useDocumentStore.getState();
  const step = document.settings.gridMm;
  const { command, copyIds } = elementsDuplicated(
    elements,
    { x: step, y: step },
    describeElements(elements),
  );
  execute(command);
  useSelectionStore.getState().setSelection(copyIds);
}

/** Desloca a seleção: um passo da grade (10 mm sem encaixe); `far` multiplica por 10. */
export function nudgeSelection(dx: -1 | 0 | 1, dy: -1 | 0 | 1, far: boolean) {
  const { settings } = useDocumentStore.getState().document;
  const step = (settings.snapToGrid ? settings.gridMm : 10) * (far ? 10 : 1);
  if (selectionHasWalls()) {
    commitSelectionMove({ x: dx * step, y: dy * step });
    return;
  }
  const elements = selectedElements();
  if (elements.length === 0) return;
  commitGeometry(
    'ElementMoved',
    elements.map((el) => ({
      id: el.id,
      transform: { ...el.transform, x: el.transform.x + dx * step, y: el.transform.y + dy * step },
      widthMm: el.widthMm,
      heightMm: el.heightMm,
    })),
  );
}

export function canReorderSelection(direction: 1 | -1): boolean {
  return canReorder(useDocumentStore.getState().document, getSelection(), direction);
}

export function reorderSelection(direction: 1 | -1) {
  const elements = allSelected();
  if (!canReorderSelection(direction)) return;
  useDocumentStore.getState().execute(
    elementsReordered(
      elements.map((e) => e.id),
      direction,
      describeElements(elements),
    ),
  );
}

/** Portas na seleção (só portas têm lado de abertura e dobradiça). */
export function selectedDoorIds(): string[] {
  const { elements } = useDocumentStore.getState().document;
  return getSelection().filter((id) => {
    const el = elements[id];
    return el?.type === 'opening' && el.kind === 'door';
  });
}

/** Inverte o lado de abertura ou a dobradiça das portas selecionadas (um Ctrl+Z). */
export function flipSelectedOpenings(which: 'swing' | 'hinge') {
  const ids = selectedDoorIds();
  if (ids.length === 0) return;
  const label = which === 'swing' ? 'Inverter lado de abertura' : 'Inverter dobradiça';
  useDocumentStore.getState().execute(openingsFlipped(ids, which, label));
}

export function selectedFurnitureIds(): string[] {
  const { elements } = useDocumentStore.getState().document;
  return getSelection().filter((id) => elements[id]?.type === 'furniture');
}

/** Espelha os móveis selecionados na largura (um Ctrl+Z). */
export function mirrorSelectedFurniture() {
  const ids = selectedFurnitureIds();
  if (ids.length > 0) useDocumentStore.getState().execute(furnitureMirrored(ids));
}
