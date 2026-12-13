import type { KonvaEventObject } from 'konva/lib/Node';
import { Group, Line } from 'react-konva';
import type { OpeningElement } from '@/domain/model/elements';
import type { Point } from '@/domain/model/primitives';
import { useSelectionStore } from '@/stores/selectionStore';
import { useViewportStore } from '@/stores/viewportStore';
import { getSelection } from '../../selection/useSelection';
import { startOpeningDrag } from '../../selection/wallEditing';
import { screenToDocument } from '../../viewport/viewport';
import { useContentTheme } from '../contentTheme';

const STROKE_PX = 1.5;
/** Cor quase transparente: o retângulo do vão só serve de área de clique. */
const HIT_FILL = 'rgba(0, 0, 0, 0.001)';

/** Clique seleciona (Shift alterna); arrastar desliza a abertura ao longo da parede. */
function onOpeningPointerDown(id: string, e: KonvaEventObject<PointerEvent>) {
  if (e.evt.button !== 0) return;
  e.cancelBubble = true; // não inicia a seleção por retângulo
  const selection = useSelectionStore.getState();
  if (e.evt.shiftKey) {
    selection.toggle(id);
    return;
  }
  selection.setSelection([id]);
  const stage = e.target.getStage();
  const pos = stage?.getPointerPosition();
  if (stage && pos && getSelection().includes(id)) {
    startOpeningDrag(stage, id, screenToDocument(pos, useViewportStore.getState().viewport));
  }
}

/**
 * Porta ou janela: o símbolo (o vão já foi recortado da parede) e uma área de clique invisível
 * cobrindo o vão. As linhas vêm prontas do domínio (`openingSymbol`).
 */
export function OpeningNode({
  element,
  symbol,
  gap,
}: {
  element: OpeningElement;
  symbol: Point[][];
  gap: Point[];
}) {
  const theme = useContentTheme();
  return (
    <Group
      id={element.id}
      name={`opening ${element.kind}`}
      visible={element.visible}
      listening={!element.locked}
      onPointerDown={(e: KonvaEventObject<PointerEvent>) => {
        onOpeningPointerDown(element.id, e);
      }}
    >
      <Line points={gap.flatMap((p) => [p.x, p.y])} closed fill={HIT_FILL} />
      {symbol.map((line, i) => (
        <Line
          key={i}
          points={line.flatMap((p) => [p.x, p.y])}
          stroke={element.kind === 'door' ? theme.door : theme.window}
          strokeWidth={STROKE_PX}
          strokeScaleEnabled={false}
          hitStrokeWidth={8}
          lineCap="round"
          lineJoin="round"
          perfectDrawEnabled={false}
        />
      ))}
    </Group>
  );
}
