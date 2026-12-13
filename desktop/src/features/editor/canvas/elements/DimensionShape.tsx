import type { KonvaEventObject } from 'konva/lib/Node';
import { Group, Line, Text } from 'react-konva';
import type { DimensionGeometry } from '@/domain/dimensions/dimensions';
import type { Point } from '@/domain/model/primitives';

/** Medidas fixas na tela (px). */
const GAP_PX = 3; // folga entre o ponto medido e a linha de chamada
const OVERSHOOT_PX = 6; // chamada passa da linha de cota
const TICK_PX = 5; // meio comprimento do traço inclinado
const FONT_PX = 11;
const TEXT_GAP_PX = 3;
const TEXT_WIDTH_PX = 120;

const add = (p: Point, v: Point, k: number) => ({ x: p.x + v.x * k, y: p.y + v.y * k });
const flat = (...pts: Point[]) => pts.flatMap((p) => [p.x, p.y]);

/**
 * Cota em desenho técnico (em mm do documento, com espessuras e textos fixos na tela):
 * linhas de chamada, linha de cota, traços inclinados a 45° nas pontas e o valor por cima.
 */
export function DimensionShape({
  geometry: g,
  text,
  scale,
  color,
  textName,
  onPointerDown,
  listening = false,
}: {
  geometry: DimensionGeometry;
  text: string;
  scale: number;
  color: string;
  textName?: string;
  onPointerDown?: (e: KonvaEventObject<PointerEvent>) => void;
  listening?: boolean;
}) {
  const px = (n: number) => n / scale;
  const out = { x: g.perp.x * g.side, y: g.perp.y * g.side };
  // A chamada vai do ponto medido até passar da linha de cota.
  const ext = (p: Point, line: Point) => {
    const toLine = (line.x - p.x) * out.x + (line.y - p.y) * out.y;
    const from = toLine > px(GAP_PX) ? add(p, out, px(GAP_PX)) : p;
    return flat(from, add(line, out, px(OVERSHOOT_PX)));
  };
  // Traço a 45° (entre a direção da cota e a perpendicular).
  const tickDir = { x: (g.dir.x + g.perp.x) / Math.SQRT2, y: (g.dir.y + g.perp.y) / Math.SQRT2 };
  const tick = (p: Point) => flat(add(p, tickDir, -px(TICK_PX)), add(p, tickDir, px(TICK_PX)));
  // Texto legível: nunca de cabeça para baixo; vertical lê de baixo para cima (−90°).
  let angle = (Math.atan2(g.dir.y, g.dir.x) * 180) / Math.PI;
  if (angle >= 90 - 1e-6) angle -= 180;
  if (angle < -90 - 1e-6) angle += 180;
  const mid = { x: (g.lineA.x + g.lineB.x) / 2, y: (g.lineA.y + g.lineB.y) / 2 };
  // Texto do lado de fora (para longe dos pontos medidos), girado em torno do próprio centro.
  const textCenter = add(mid, out, px(TEXT_GAP_PX + FONT_PX / 2));
  const stroke = {
    stroke: color,
    strokeWidth: 1,
    strokeScaleEnabled: false,
    perfectDrawEnabled: false,
  };

  return (
    <Group listening={listening} onPointerDown={onPointerDown}>
      <Line points={ext(g.a, g.lineA)} {...stroke} listening={false} />
      <Line points={ext(g.b, g.lineB)} {...stroke} listening={false} />
      <Line name="dimension-line" points={flat(g.lineA, g.lineB)} {...stroke} hitStrokeWidth={10} />
      <Line points={tick(g.lineA)} {...stroke} strokeWidth={1.5} listening={false} />
      <Line points={tick(g.lineB)} {...stroke} strokeWidth={1.5} listening={false} />
      <Text
        name={textName}
        text={text}
        x={textCenter.x}
        y={textCenter.y}
        rotation={angle}
        width={px(TEXT_WIDTH_PX)}
        offsetX={px(TEXT_WIDTH_PX) / 2}
        offsetY={px(FONT_PX) / 2}
        align="center"
        verticalAlign="middle"
        fontSize={px(FONT_PX)}
        fill={color}
      />
    </Group>
  );
}
