import type Konva from 'konva';
import type { Ref } from 'react';
import { Group, Layer } from 'react-konva';
import { useMemo } from 'react';
import type { Element } from '@/domain/model/elements';
import type { Id, Point } from '@/domain/model/primitives';
import { wallOutlines } from '@/domain/walls/outline';
import { useUiStore } from '@/stores/uiStore';
import { useDisplayedDocument } from '../selection/wallEditing';
import type { Viewport } from '../viewport/viewport';
import { ImageNode } from './elements/ImageNode';
import { WallNode, WallStroke } from './elements/WallNode';

function ElementNode({ element, outlines }: { element: Element; outlines: Map<Id, Point[]> }) {
  // Um case por tipo de elemento; portas, móveis… entram nas próximas tarefas.
  switch (element.type) {
    case 'image':
      return <ImageNode element={element} />;
    case 'wall': {
      const outline = outlines.get(element.id);
      return outline ? <WallNode element={element} outline={outline} /> : null;
    }
  }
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
  const outlines = useMemo(() => wallOutlines(document), [document]);

  return (
    <Layer
      ref={ref}
      listening={isSelecting}
      x={viewport.x}
      y={viewport.y}
      scaleX={viewport.scale}
      scaleY={viewport.scale}
    >
      {document.layers.map((layer) => (
        <Group
          key={layer.id}
          visible={layer.visible}
          opacity={layer.opacity}
          listening={!layer.locked}
        >
          {layer.elementIds.map((id) => {
            const element = document.elements[id];
            const outline = outlines.get(id);
            return element?.type === 'wall' && outline ? (
              <WallStroke key={`stroke-${id}`} element={element} outline={outline} />
            ) : null;
          })}
          {layer.elementIds.map((id) => {
            const element = document.elements[id];
            return element ? <ElementNode key={id} element={element} outlines={outlines} /> : null;
          })}
        </Group>
      ))}
    </Layer>
  );
}
