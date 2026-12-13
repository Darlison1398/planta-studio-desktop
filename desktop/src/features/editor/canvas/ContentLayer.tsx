import { Group, Layer } from 'react-konva';
import type { Element } from '@/domain/model/elements';
import { useDocumentStore } from '@/stores/documentStore';
import type { Viewport } from '../viewport/viewport';
import { ImageNode } from './elements/ImageNode';

function ElementNode({ element }: { element: Element }) {
  // Um case por tipo de elemento; paredes, portas, móveis… entram na Fase 4.
  switch (element.type) {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- hoje só existe 'image'
    case 'image':
      return <ImageNode element={element} />;
  }
}

/**
 * Conteúdo do documento, em mm, transformado pela viewport.
 * Cada camada do usuário é um Group (não uma Layer do Konva).
 */
export function ContentLayer({ viewport }: { viewport: Viewport }) {
  const document = useDocumentStore((s) => s.document);

  return (
    <Layer
      x={viewport.x}
      y={viewport.y}
      scaleX={viewport.scale}
      scaleY={viewport.scale}
      // Seleção e interação com elementos chegam na tarefa 2.2.
      listening={false}
    >
      {document.layers.map((layer) => (
        <Group key={layer.id} visible={layer.visible} opacity={layer.opacity}>
          {layer.elementIds.map((id) => {
            const element = document.elements[id];
            return element ? <ElementNode key={id} element={element} /> : null;
          })}
        </Group>
      ))}
    </Layer>
  );
}
