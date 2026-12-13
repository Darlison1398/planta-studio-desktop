import type Konva from 'konva';
import { type RefObject, useEffect, useRef } from 'react';
import { Layer, Rect, Transformer } from 'react-konva';
import { normalizeDegrees, type Rect as DocRect } from '@/domain/geometry/bounds';
import { isTransformable } from '@/domain/model/elements';
import type { GeometryChange } from '@/domain/model/operations';
import { useDocumentStore } from '@/stores/documentStore';
import { commitGeometry } from '../selection/editSelection';
import { useSelection } from '../selection/useSelection';
import type { Viewport } from '../viewport/viewport';
import { useEditPreviewStore } from '../selection/wallEditing';
import { canvasTheme } from './canvasTheme';
import { WallSelection } from './WallSelection';

const ROTATION_SNAPS = [0, 45, 90, 135, 180, 225, 270, 315];
const MIN_BOX_PX = 4;

interface InteractionLayerProps {
  contentRef: RefObject<Konva.Layer | null>;
  viewport: Viewport;
  /** Retângulo de seleção em andamento, em px de tela. */
  marquee: DocRect | null;
}

/**
 * Camada de interação, em coordenadas de tela (alças com tamanho fixo em qualquer zoom):
 * Transformer da seleção e retângulo de seleção.
 */
export function InteractionLayer({ contentRef, viewport, marquee }: InteractionLayerProps) {
  const transformerRef = useRef<Konva.Transformer>(null);
  const transformKind = useRef<'ElementResized' | 'ElementRotated'>('ElementResized');
  const selection = useSelection();
  const elements = useDocumentStore((s) => s.document.elements);
  const preview = useEditPreviewStore((s) => s.preview);

  useEffect(() => {
    const transformer = transformerRef.current;
    const layer = contentRef.current;
    if (!transformer || !layer) return;
    // Caixa de redimensionar/girar só quando tudo na seleção é transformável (sem paredes).
    const allTransformable = selection.every((id) => {
      const el = elements[id];
      return !!el && isTransformable(el);
    });
    const nodes = allTransformable
      ? selection
          .map((id) => layer.findOne((node: Konva.Node) => node.id() === id))
          .filter((node): node is Konva.Node => !!node)
      : [];
    transformer.nodes(nodes);
  }, [selection, elements, contentRef]);

  useEffect(() => {
    transformerRef.current?.forceUpdate();
  }, [viewport, preview]);

  const onTransformStart = () => {
    const anchor = transformerRef.current?.getActiveAnchor();
    transformKind.current = anchor === 'rotater' ? 'ElementRotated' : 'ElementResized';
  };

  /** O Konva redimensiona via escala; convertemos em largura/altura reais e zeramos a escala. */
  const onTransformEnd = () => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const { elements } = useDocumentStore.getState().document;
    const changes: GeometryChange[] = [];
    for (const node of transformer.nodes()) {
      const element = elements[node.id()];
      if (!element || !isTransformable(element)) continue;
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();
      node.scale({ x: 1, y: 1 });
      changes.push({
        id: element.id,
        transform: { x: node.x(), y: node.y(), rotationDeg: normalizeDegrees(node.rotation()) },
        widthMm: element.widthMm * scaleX,
        heightMm: element.heightMm * scaleY,
      });
    }
    commitGeometry(transformKind.current, changes);
  };

  return (
    <Layer>
      <WallSelection selection={selection} viewport={viewport} />
      <Transformer
        ref={transformerRef}
        flipEnabled={false}
        ignoreStroke
        rotationSnaps={ROTATION_SNAPS}
        rotationSnapTolerance={5}
        rotateAnchorOffset={24}
        anchorSize={8}
        anchorCornerRadius={2}
        borderStroke={canvasTheme.selection}
        anchorStroke={canvasTheme.selection}
        anchorFill={canvasTheme.anchorFill}
        boundBoxFunc={(oldBox, newBox) =>
          Math.abs(newBox.width) < MIN_BOX_PX || Math.abs(newBox.height) < MIN_BOX_PX
            ? oldBox
            : newBox
        }
        onTransformStart={onTransformStart}
        onTransformEnd={onTransformEnd}
      />
      {marquee && (
        <Rect
          {...marquee}
          fill={canvasTheme.selectionFill}
          stroke={canvasTheme.selection}
          strokeWidth={1}
          listening={false}
        />
      )}
    </Layer>
  );
}
