import { SHEET_INK, SHEET_MUTED, type SheetOp } from '@/domain/export/sheet';

const PT_MM = 25.4 / 72;

/** A folha desenhada em SVG (mm), com a mesma lista de desenhos do PDF. */
export function SheetPreview({
  page,
  ops,
  images,
}: {
  page: { width: number; height: number };
  ops: SheetOp[];
  /** URL de cada imagem (chave da operação 'image': 'plan' ou o id da vista). */
  images: Readonly<Record<string, string | undefined>>;
}) {
  return (
    <svg
      role="img"
      aria-label="Prévia da prancha"
      viewBox={`0 0 ${String(page.width)} ${String(page.height)}`}
      className="max-h-full max-w-full bg-white shadow"
      style={{ aspectRatio: `${String(page.width)} / ${String(page.height)}` }}
    >
      {ops.map((op, i) => {
        switch (op.kind) {
          case 'image': {
            const href = images[op.key];
            return href ? (
              <image
                key={i}
                href={href}
                x={op.x}
                y={op.y}
                width={op.width}
                height={op.height}
                preserveAspectRatio="none"
              />
            ) : null;
          }
          case 'rect':
            return (
              <rect
                key={i}
                x={op.x}
                y={op.y}
                width={op.width}
                height={op.height}
                fill={op.fill ?? 'none'}
                stroke={op.stroke ? SHEET_INK : 'none'}
                strokeWidth={op.stroke ?? 0}
              />
            );
          case 'line':
            return (
              <line
                key={i}
                x1={op.x1}
                y1={op.y1}
                x2={op.x2}
                y2={op.y2}
                stroke={SHEET_INK}
                strokeWidth={op.width}
              />
            );
          case 'text':
            return (
              <text
                key={i}
                x={op.x}
                y={op.y}
                fontSize={op.sizePt * PT_MM}
                fontFamily="Helvetica, Arial, sans-serif"
                fontWeight={op.bold ? 700 : 400}
                fill={op.muted ? SHEET_MUTED : SHEET_INK}
                textAnchor={op.align === 'right' ? 'end' : 'start'}
              >
                {op.text}
              </text>
            );
        }
      })}
    </svg>
  );
}
