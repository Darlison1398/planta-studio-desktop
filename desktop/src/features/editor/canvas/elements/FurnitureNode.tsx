import { Group, Rect } from 'react-konva';
import { catalogItem } from '@/domain/furniture/catalog';
import type { FurnitureElement } from '@/domain/model/elements';
import { useElementInteraction } from '../../selection/useElementInteraction';
import { useContentTheme } from '../contentTheme';
import { FurnitureShapes } from './FurnitureSymbol';

/** Móvel do documento: Group no centro, girado; o desenho vem do catálogo (ou uma caixa). */
export function FurnitureNode({ element }: { element: FurnitureElement }) {
  const theme = useContentTheme();
  const interaction = useElementInteraction(element);
  const { transform, widthMm, heightMm } = element;
  const item = catalogItem(element.catalogId);
  return (
    <Group
      {...interaction}
      name="furniture"
      x={transform.x}
      y={transform.y}
      rotation={transform.rotationDeg}
      visible={element.visible}
      listening={!element.locked}
    >
      {item?.hitWholeBox && (
        // Desenho só de linhas (vaga): o clique vale na caixa inteira.
        <Rect
          x={-widthMm / 2}
          y={-heightMm / 2}
          width={widthMm}
          height={heightMm}
          fill="transparent"
        />
      )}
      {item ? (
        <FurnitureShapes
          shapes={item.shapes}
          widthMm={widthMm}
          depthMm={heightMm}
          mirrored={element.mirrored}
        />
      ) : (
        <Rect
          x={-widthMm / 2}
          y={-heightMm / 2}
          width={widthMm}
          height={heightMm}
          fill={theme.furnitureFill}
          stroke={theme.furniture}
          strokeWidth={1}
          strokeScaleEnabled={false}
        />
      )}
    </Group>
  );
}
