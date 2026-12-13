import { useMemo, useState } from 'react';
import { CATEGORIES, searchCatalog, type FurnitureCategory } from '@/domain/furniture/catalog';
import { formatLength } from '@/domain/units/length';
import {
  pickFurniture,
  useFurnitureToolStore,
} from '@/features/editor/tools/furniture/furnitureTool';
import { useDocumentStore } from '@/stores/documentStore';
import { FurnitureThumbnail } from './FurnitureThumbnail';

/**
 * Painel do catálogo (ferramenta Móveis): busca, categorias e miniaturas proporcionais. Abre por
 * cima da borda esquerda do canvas, sem deslocar o desenho.
 */
export function FurnitureCatalog() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FurnitureCategory | null>(null);
  const held = useFurnitureToolStore((s) => s.itemId);
  const unit = useDocumentStore((s) => s.document.settings.displayUnit);
  const items = useMemo(
    () => searchCatalog(query).filter((item) => !category || item.category === category),
    [query, category],
  );
  const size = (mm: number) => formatLength(mm, unit).replace(/\s?m$/, '');

  return (
    <aside
      aria-label="Catálogo de móveis"
      className="absolute inset-y-0 left-0 z-10 flex w-60 flex-col border-r border-line bg-panel shadow-lg"
    >
      <div className="space-y-2 border-b border-line p-3">
        <input
          type="search"
          aria-label="Buscar móvel"
          placeholder="Buscar móvel…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
          className="h-7 w-full rounded border border-line bg-canvas px-2 text-xs text-fg outline-none placeholder:text-muted focus:border-accent"
        />
        <div role="group" aria-label="Categorias" className="flex flex-wrap gap-1">
          {[null, ...CATEGORIES].map((c) => (
            <button
              key={c ?? 'todas'}
              type="button"
              aria-pressed={category === c}
              onClick={() => {
                setCategory(c);
              }}
              className="rounded px-1.5 py-0.5 text-[11px] text-muted hover:bg-hover aria-pressed:bg-accent/20 aria-pressed:text-fg"
            >
              {c ?? 'Todas'}
            </button>
          ))}
        </div>
        <p className="text-[11px] leading-snug text-muted">
          Escolha um item e clique na planta. <kbd>R</kbd> gira, <kbd>Esc</kbd> solta.
        </p>
      </div>
      <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-1 overflow-auto p-2">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={held === item.id}
              aria-label={item.name}
              onClick={() => {
                pickFurniture(item.id);
              }}
              className="flex w-full flex-col items-center gap-1 rounded border border-transparent p-1.5 text-center hover:bg-hover aria-pressed:border-accent aria-pressed:bg-accent/15"
            >
              <FurnitureThumbnail item={item} />
              <span className="text-[11px] leading-tight text-fg">{item.name}</span>
              <span className="text-[10px] text-muted tabular-nums">
                {size(item.widthMm)} × {formatLength(item.depthMm, unit)}
              </span>
            </button>
          </li>
        ))}
        {items.length === 0 && (
          <li className="col-span-2 py-4 text-center text-xs text-muted">Nada encontrado.</li>
        )}
      </ul>
    </aside>
  );
}
