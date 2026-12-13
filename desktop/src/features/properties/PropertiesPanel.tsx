import { Panel, PanelEmptyState } from '@/components/ui/Panel';
import { useMemo } from 'react';
import { isTransformable, type WallElement } from '@/domain/model/elements';
import { useSelection } from '@/features/editor/selection/useSelection';
import { useDocumentStore } from '@/stores/documentStore';
import { DocumentSettingsSection } from './DocumentSettingsSection';
import { DimensionProperties } from './DimensionProperties';
import { ElementProperties } from './ElementProperties';
import { OpeningProperties } from './OpeningProperties';
import { RoomProperties } from './RoomProperties';
import { WallProperties } from './WallProperties';

/**
 * Sem seleção: configurações do projeto. Um elemento: suas propriedades. Só paredes (uma ou
 * várias): propriedades de parede. Outras combinações: contagem.
 */
export function PropertiesPanel() {
  const selection = useSelection();
  const elements = useDocumentStore((s) => s.document.elements);
  const element = selection.length === 1 && selection[0] ? elements[selection[0]] : undefined;
  const walls = useMemo(() => {
    const selected = selection
      .map((id) => elements[id])
      .filter((e): e is WallElement => e?.type === 'wall');
    return selected.length > 0 && selected.length === selection.length ? selected : null;
  }, [selection, elements]);

  return (
    <Panel title={selection.length === 0 ? 'Projeto' : 'Propriedades'} className="min-h-0 flex-1">
      {selection.length === 0 && <DocumentSettingsSection />}
      {element && isTransformable(element) && (
        <ElementProperties key={element.id} element={element} />
      )}
      {walls && <WallProperties walls={walls} />}
      {element?.type === 'opening' && <OpeningProperties key={element.id} opening={element} />}
      {element?.type === 'room' && <RoomProperties key={element.id} room={element} />}
      {element?.type === 'dimension' && (
        <DimensionProperties key={element.id} dimension={element} />
      )}
      {selection.length > 1 && !walls && (
        <PanelEmptyState>
          {selection.length} elementos selecionados. Arraste para mover todos juntos.
        </PanelEmptyState>
      )}
    </Panel>
  );
}
