import type { KonvaEventObject } from 'konva/lib/Node';
import { Group } from 'react-konva';
import type { DimensionGeometry } from '@/domain/dimensions/dimensions';
import type { DimensionElement } from '@/domain/model/elements';
import { formatLength, type LengthUnit } from '@/domain/units/length';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { getSelection } from '../../selection/useSelection';
import { startDimensionDrag } from '../../selection/wallEditing';
import { screenToDocument } from '../../viewport/viewport';
import { useContentTheme } from '../contentTheme';
import { DimensionShape } from './DimensionShape';

/** Clique seleciona (Shift alterna); arrastar muda o afastamento da linha de cota. */
function onDimensionPointerDown(id: string, e: KonvaEventObject<PointerEvent>) {
  if (e.evt.button !== 0) return;
  e.cancelBubble = true;
  const selection = useSelectionStore.getState();
  if (e.evt.shiftKey) {
    selection.toggle(id);
    return;
  }
  selection.setSelection([id]);
  const stage = e.target.getStage();
  const pos = stage?.getPointerPosition();
  if (stage && pos && getSelection().includes(id)) {
    startDimensionDrag(stage, id, screenToDocument(pos, useViewportStore.getState().viewport));
  }
}

/** Cota do documento (por cima de tudo). */
export function DimensionNode({
  element,
  geometry,
  unit,
  scale,
}: {
  element: DimensionElement;
  geometry: DimensionGeometry;
  unit: LengthUnit;
  scale: number;
}) {
  const theme = useContentTheme();
  return (
    <Group id={element.id} name="dimension" visible={element.visible} listening={!element.locked}>
      <DimensionShape
        geometry={geometry}
        text={formatLength(geometry.length, unit)}
        scale={scale}
        color={theme.dimension}
        textName="dimension-text"
        listening
        onPointerDown={(e) => {
          onDimensionPointerDown(element.id, e);
        }}
      />
    </Group>
  );
}
