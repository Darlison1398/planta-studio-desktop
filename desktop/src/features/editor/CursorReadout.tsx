import { formatLength } from '@/domain/units/length';
import { useDocumentStore } from '@/stores/documentStore';
import { useViewportStore } from '@/stores/viewportStore';

/** Coordenadas do cursor no documento, na unidade de exibição do projeto. */
export function CursorReadout() {
  const cursor = useViewportStore((s) => s.cursor);
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);

  return (
    <span aria-label="Posição do cursor" className="min-w-44 text-right tabular-nums">
      {cursor ? `X ${formatLength(cursor.x, unit)}   Y ${formatLength(cursor.y, unit)}` : ''}
    </span>
  );
}
