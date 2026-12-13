import type Konva from 'konva';
import type { Ref } from 'react';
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
export function ContentLayer({ viewport, ref }: { viewport: Viewport; ref?: Ref<Konva.Layer> }) {
  const document = useDocumentStore((s) => s.document);

  return (
    <Layer ref={ref} x={viewport.x} y={viewport.y} scaleX={viewport.scale} scaleY={viewport.scale}>
      {document.layers.map((layer) => (
        <Group
          key={layer.id}
          visible={layer.visible}
          opacity={layer.opacity}
          listening={!layer.locked}
        >
          {layer.elementIds.map((id) => {
            const element = document.elements[id];
            return element ? <ElementNode key={id} element={element} /> : null;
          })}
        </Group>
      ))}
    </Layer>
  );
}
