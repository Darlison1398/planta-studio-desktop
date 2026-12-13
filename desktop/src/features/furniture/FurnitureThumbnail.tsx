import type { CatalogItem } from '@/domain/furniture/catalog';
import { placeShape } from '@/domain/furniture/symbol';

/** Miniatura do catálogo: o mesmo desenho da planta, em SVG, com a proporção real. */
export function FurnitureThumbnail({ item, size = 52 }: { item: CatalogItem; size?: number }) {
  const p = { w: item.widthMm, h: item.depthMm, mirrored: false };
  const pad = Math.max(item.widthMm, item.depthMm) * 0.06;
  const viewBox = [
    -item.widthMm / 2 - pad,
    -item.depthMm / 2 - pad,
    item.widthMm + 2 * pad,
    item.depthMm + 2 * pad,
  ].join(' ');
  const stroke = { vectorEffect: 'non-scaling-stroke' as const };
  return (
    <svg viewBox={viewBox} width={size} height={size} aria-hidden className="text-fg">
      <g fill="var(--color-panel)" stroke="currentColor" strokeWidth={1.2}>
        {item.shapes.map((shape, i) => {
          const s = placeShape(shape, p);
          switch (s.kind) {
            case 'rect':
              return (
                <rect
                  key={i}
                  x={s.x}
                  y={s.y}
                  width={s.width}
                  height={s.height}
                  rx={s.radius}
                  {...stroke}
                  {...(s.accent ? { fill: 'currentColor' } : {})}
                />
              );
            case 'ellipse':
              return (
                <ellipse
                  key={i}
                  cx={s.cx}
                  cy={s.cy}
                  rx={s.rx}
                  ry={s.ry}
                  {...stroke}
                  {...(s.accent ? { fill: 'currentColor' } : {})}
                />
              );
            case 'line':
              return <polyline key={i} points={s.points.join(' ')} fill="none" {...stroke} />;
          }
        })}
      </g>
    </svg>
  );
}
