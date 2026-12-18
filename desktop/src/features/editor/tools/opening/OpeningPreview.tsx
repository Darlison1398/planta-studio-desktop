import Konva from 'konva';
import { Label, Layer, Line, Tag, Text } from 'react-konva';
import { createOpeningElement, type OpeningKind } from '@/domain/model/elements';
import { formatLength } from '@/domain/units/length';
import { framePoint, openingSymbol } from '@/domain/walls/openings';
import { useUiStore } from '@/stores/uiStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useViewportStore } from '@/stores/viewportStore';
import { canvasTheme } from '../../canvas/canvasTheme';
import type { Viewport } from '../../viewport/viewport';
import { openingPlacementFor, useOpeningToolStore } from './openingTool';

const LABEL_FONT_PX = 12;
const LABEL_PADDING_PX = 4;

let measurer: Konva.Text | null = null;

/** Deslocamento que centra o rótulo no ponto (mede o texto com a mesma fonte). */
function centerOffset(text: string, scale: number) {
  measurer ??= new Konva.Text({ fontSize: LABEL_FONT_PX });
  const size = measurer.measureSize(text);
  return {
    offsetX: (size.width / 2 + LABEL_PADDING_PX) / scale,
    offsetY: (LABEL_FONT_PX / 2 + LABEL_PADDING_PX) / scale,
  };
}
const LABEL_GAP_PX = 18;

/**
 * Prévia das ferramentas Porta e Janela, no espaço do documento: a abertura na parede sob o
 * cursor (vermelha se não couber) e as distâncias até as duas pontas da parede.
 */
export function OpeningPreview({ viewport, kind }: { viewport: Viewport; kind: OpeningKind }) {
  const cursor = useViewportStore((s) => s.cursor);
  const alt = useOpeningToolStore((s) => s.alt);
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);
  const doorStyle = useUiStore((s) => s.doorStyle);
  // O documento entra na dependência (paredes e aberturas existentes).
  useDocumentStore((s) => s.document);
  if (!cursor) return null;
  const placement = openingPlacementFor(cursor, kind, alt);
  if (!placement) return null;

  const { frame, offsetMm, widthMm } = placement;
  const scale = viewport.scale;
  const from = offsetMm - widthMm / 2;
  const to = offsetMm + widthMm / 2;
  const h = frame.half;
  const gap = [
    framePoint(frame, from, h),
    framePoint(frame, to, h),
    framePoint(frame, to, -h),
    framePoint(frame, from, -h),
  ];
  const color = placement.problem ? canvasTheme.openingPreviewInvalid : canvasTheme.selection;
  const symbol = openingSymbol(
    frame,
    createOpeningElement({
      layerId: placement.wallId,
      wallId: placement.wallId,
      kind,
      offsetMm,
      hinge: placement.hinge,
      swing: placement.swing,
      style: doorStyle,
    }),
  );
  // Rótulos do lado oposto ao que a porta abre (para não cobrir o arco).
  const side = placement.swing === 'left' ? -1 : 1;
  const labelOffset = side * (h + LABEL_GAP_PX / scale);
  const labels = [
    { u: from / 2, value: placement.gaps[0] },
    { u: (to + frame.length) / 2, value: placement.gaps[1] },
  ].filter((l) => l.value > 0.5);

  return (
    <Layer listening={false} x={viewport.x} y={viewport.y} scaleX={scale} scaleY={scale}>
      <Line
        points={gap.flatMap((p) => [p.x, p.y])}
        closed
        fill={placement.problem ? 'rgba(255, 120, 120, 0.25)' : canvasTheme.wallPreviewFill}
        stroke={color}
        strokeWidth={1}
        strokeScaleEnabled={false}
      />
      {symbol.map((line, i) => (
        <Line
          key={i}
          points={line.flatMap((p) => [p.x, p.y])}
          stroke={color}
          strokeWidth={1.5}
          strokeScaleEnabled={false}
        />
      ))}
      {labels.map(({ u, value }) => {
        const at = framePoint(frame, u, labelOffset);
        return (
          <Label key={u} x={at.x} y={at.y} {...centerOffset(formatLength(value, unit), scale)}>
            <Tag
              fill={canvasTheme.labelBackground}
              cornerRadius={3 / scale}
              pointerDirection="none"
            />
            <Text
              name="opening-gap"
              text={formatLength(value, unit)}
              fontSize={LABEL_FONT_PX / scale}
              padding={LABEL_PADDING_PX / scale}
              fill={canvasTheme.label}
            />
          </Label>
        );
      })}
    </Layer>
  );
}
