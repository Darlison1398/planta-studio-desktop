import { Group, Line } from 'react-konva';
import type { OpeningElement } from '@/domain/model/elements';
import type { Point } from '@/domain/model/primitives';
import { canvasTheme } from '../canvasTheme';

const STROKE_PX = 1.5;

/**
 * Porta ou janela: só o símbolo (o vão já foi recortado da parede). As linhas vêm prontas do
 * domínio (`openingSymbol`). Até a 4.2b, aberturas não são selecionáveis.
 */
export function OpeningNode({ element, symbol }: { element: OpeningElement; symbol: Point[][] }) {
  return (
    <Group
      id={element.id}
      name={`opening ${element.kind}`}
      visible={element.visible}
      listening={false}
    >
      {symbol.map((line, i) => (
        <Line
          key={i}
          points={line.flatMap((p) => [p.x, p.y])}
          stroke={element.kind === 'door' ? canvasTheme.door : canvasTheme.window}
          strokeWidth={STROKE_PX}
          strokeScaleEnabled={false}
          lineCap="round"
          lineJoin="round"
          perfectDrawEnabled={false}
        />
      ))}
    </Group>
  );
}
