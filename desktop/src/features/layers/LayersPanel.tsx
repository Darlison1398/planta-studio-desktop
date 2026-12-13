import { Panel } from '@/components/ui/Panel';
import { useSelection } from '@/features/editor/selection/useSelection';
import { useDocumentStore } from '@/stores/documentStore';
import { LayerRow } from './LayerRow';

/** Camadas do documento, do topo para o fundo, com os elementos de cada uma. */
export function LayersPanel() {
  const layers = useDocumentStore((s) => s.document.layers);
  const selection = useSelection();

  return (
    <Panel title="Camadas" className="h-72 border-t border-line">
      <ul aria-label="Camadas do documento" className="flex flex-col gap-0.5">
        {layers
          .map((layer, index) => ({ layer, index }))
          .reverse()
          .map(({ layer, index }) => (
            <LayerRow
              key={layer.id}
              layer={layer}
              index={index}
              layerCount={layers.length}
              selection={selection}
            />
          ))}
      </ul>
    </Panel>
  );
}
