import { Group, Line, Text } from 'react-konva';
import type { RoomElement } from '@/domain/model/elements';
import type { Point } from '@/domain/model/primitives';
import { labelPoint, polygonArea } from '@/domain/rooms/polygon';
import { formatArea } from '@/domain/units/area';
import { useContentTheme } from '../contentTheme';

const NAME_PX = 13;
const AREA_PX = 11;
const LABEL_WIDTH_PX = 160;

/**
 * Ambiente: piso preenchido (abaixo das paredes). O clique é tratado pela seleção por retângulo
 * (arrastar começa um retângulo; clicar seleciona o ambiente), por isso o nó tem `name="room"`.
 */
export function RoomNode({ element, polygon }: { element: RoomElement; polygon: Point[] }) {
  const theme = useContentTheme();
  return (
    <Line
      id={element.id}
      name="room"
      points={polygon.flatMap((p) => [p.x, p.y])}
      closed
      visible={element.visible}
      listening={!element.locked}
      fill={theme.roomFill[element.color]}
      perfectDrawEnabled={false}
    />
  );
}

/** Rótulo do ambiente (nome e área útil), com tamanho fixo na tela. Por cima das paredes. */
export function RoomLabel({
  element,
  polygon,
  scale,
}: {
  element: RoomElement;
  polygon: Point[];
  scale: number;
}) {
  const theme = useContentTheme();
  const at = labelPoint(polygon);
  const width = LABEL_WIDTH_PX / scale;
  return (
    <Group x={at.x} y={at.y} visible={element.visible} listening={false}>
      <Text
        name="room-name"
        text={element.name}
        x={-width / 2}
        y={-(NAME_PX + 2) / scale}
        width={width}
        align="center"
        fontSize={NAME_PX / scale}
        fontStyle="bold"
        fill={theme.roomLabel}
        ellipsis
        wrap="none"
      />
      <Text
        name="room-area"
        text={formatArea(polygonArea(polygon))}
        x={-width / 2}
        y={2 / scale}
        width={width}
        align="center"
        fontSize={AREA_PX / scale}
        fill={theme.roomLabelMuted}
      />
    </Group>
  );
}
