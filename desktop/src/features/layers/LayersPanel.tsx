import { Panel, PanelEmptyState } from '@/components/ui/Panel';
import { useDocumentStore } from '@/stores/documentStore';

/** Lista as camadas do documento, do topo para o fundo. Edição na tarefa 2.3. */
export function LayersPanel() {
  const layers = useDocumentStore((s) => s.document.layers);
  const topFirst = [...layers].reverse();

  return (
    <Panel title="Camadas" className="h-64 border-t border-line">
      {topFirst.length === 0 ? (
        <PanelEmptyState>O documento não tem camadas.</PanelEmptyState>
      ) : (
        <ul aria-label="Camadas do documento">
          {topFirst.map((layer) => (
            <li key={layer.id} className="flex h-7 items-center justify-between text-xs">
              <span className="truncate">{layer.name}</span>
              <span className="text-muted tabular-nums">{layer.elementIds.length}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
