import type { ProjectDocument } from '@/domain/model/document';
import type Konva from 'konva';
import type { Ref } from 'react';
import { Group, Layer } from 'react-konva';
import { useMemo } from 'react';
import type { Element } from '@/domain/model/elements';
import { wallDisplay, type WallDisplay } from '@/domain/walls/display';
import { useUiStore } from '@/stores/uiStore';
import { useDisplayedDocument } from '../selection/wallEditing';
import type { Viewport } from '../viewport/viewport';
import { ImageNode } from './elements/ImageNode';
import { DimensionNode } from './elements/DimensionNode';
import { FurnitureNode } from './elements/FurnitureNode';
import { OpeningNode } from './elements/OpeningNode';
import { RoomLabel, RoomNode } from './elements/RoomNode';
import { WallNode, WallStroke } from './elements/WallNode';

function ElementNode({ element, display }: { element: Element; display: WallDisplay }) {
  // Um case por tipo de elemento.
  switch (element.type) {
    case 'image':
      return <ImageNode element={element} />;
    case 'furniture':
      return <FurnitureNode element={element} />;
    case 'wall': {
      const pieces = display.pieces.get(element.id);
      return pieces ? <WallNode element={element} pieces={pieces} /> : null;
    }
    case 'opening':
      // Desenhadas numa passada própria, por cima das paredes.
      return null;
    case 'room': {
      const polygon = display.rooms.get(element.id);
      return polygon ? <RoomNode element={element} polygon={polygon} /> : null;
    }
    case 'dimension':
      // Desenhadas por cima de tudo, numa passada própria.
      return null;
  }
}

/** O que entra no desenho (a exportação pode deixar de fora). */
export interface ContentOptions {
  images: boolean;
  dimensions: boolean;
  roomLabels: boolean;
}

const ALL: ContentOptions = { images: true, dimensions: true, roomLabels: true };

/**
 * Desenho do documento em mm (sem transformação): camadas como Groups, depois rótulos dos
 * ambientes e cotas por cima. `scale` (px por mm) mantém textos e traços com tamanho fixo.
 * Usado pelo canvas e pela exportação.
 */
export function DocumentContent({
  document,
  scale,
  options = ALL,
}: {
  document: ProjectDocument;
  scale: number;
  options?: ContentOptions;
}) {
  const display = useMemo(() => wallDisplay(document), [document]);
  return (
    <>
      {document.layers.map((layer) => (
        <Group
          key={layer.id}
          visible={layer.visible}
          opacity={layer.opacity}
          listening={!layer.locked}
        >
          {layer.elementIds.map((id) => {
            const element = document.elements[id];
            const pieces = display.pieces.get(id);
            return element?.type === 'wall' && pieces ? (
              <WallStroke key={`stroke-${id}`} element={element} pieces={pieces} />
            ) : null;
          })}
          {layer.elementIds.map((id) => {
            const element = document.elements[id];
            if (!element || (element.type === 'image' && !options.images)) return null;
            return <ElementNode key={id} element={element} display={display} />;
          })}
          {layer.elementIds.map((id) => {
            const element = document.elements[id];
            const symbol = display.symbols.get(id);
            const gap = display.gaps.get(id);
            return element?.type === 'opening' && symbol && gap ? (
              <OpeningNode key={id} element={element} symbol={symbol} gap={gap} />
            ) : null;
          })}
        </Group>
      ))}
      {/* Rótulos dos ambientes por cima de tudo (paredes não os cobrem). */}
      {document.layers.map((layer) =>
        layer.visible && options.roomLabels
          ? layer.elementIds.map((id) => {
              const element = document.elements[id];
              const polygon = display.rooms.get(id);
              return element?.type === 'room' && polygon ? (
                <RoomLabel key={`label-${id}`} element={element} polygon={polygon} scale={scale} />
              ) : null;
            })
          : null,
      )}
      {/* Cotas por cima de tudo. */}
      {document.layers.map((layer) =>
        layer.visible && options.dimensions ? (
          <Group key={`dims-${layer.id}`} opacity={layer.opacity} listening={!layer.locked}>
            {layer.elementIds.map((id) => {
              const element = document.elements[id];
              const geometry = display.dimensions.get(id);
              return element?.type === 'dimension' && geometry ? (
                <DimensionNode
                  key={id}
                  element={element}
                  geometry={geometry}
                  unit={document.settings.displayUnit}
                  scale={scale}
                />
              ) : null;
            })}
          </Group>
        ) : null,
      )}
    </>
  );
}

/**
 * Conteúdo do documento, em mm, transformado pela viewport.
 * Cada camada do usuário é um Group (não uma Layer do Konva).
 */
export function ContentLayer({ viewport, ref }: { viewport: Viewport; ref?: Ref<Konva.Layer> }) {
  // Com a prévia de um arraste de paredes aplicada (paredes ligadas esticam ao vivo).
  const document = useDisplayedDocument();
  // Só a ferramenta Selecionar interage com os elementos; as outras recebem os cliques no Stage.
  const isSelecting = useUiStore((s) => s.tool === 'select');

  return (
    <Layer
      ref={ref}
      listening={isSelecting}
      x={viewport.x}
      y={viewport.y}
      scaleX={viewport.scale}
      scaleY={viewport.scale}
    >
      <DocumentContent document={document} scale={viewport.scale} />
    </Layer>
  );
}
