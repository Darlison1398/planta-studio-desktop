import { Panel, PanelEmptyState } from '@/components/ui/Panel';
import { isTransformable } from '@/domain/model/elements';
import { useSelection } from '@/features/editor/selection/useSelection';
import { useDocumentStore } from '@/stores/documentStore';
import { DocumentSettingsSection } from './DocumentSettingsSection';
import { ElementProperties } from './ElementProperties';

/**
 * Sem seleção: configurações do projeto. Um elemento: suas propriedades.
 * Vários: contagem (edição em grupo fica para depois).
 */
export function PropertiesPanel() {
  const selection = useSelection();
  const element = useDocumentStore((s) =>
    selection.length === 1 && selection[0] ? s.document.elements[selection[0]] : undefined,
  );

  return (
    <Panel title={selection.length === 0 ? 'Projeto' : 'Propriedades'} className="min-h-0 flex-1">
      {selection.length === 0 && <DocumentSettingsSection />}
      {element && isTransformable(element) && (
        <ElementProperties key={element.id} element={element} />
      )}
      {selection.length > 1 && (
        <PanelEmptyState>
          {selection.length} elementos selecionados. Arraste para mover todos juntos, ou use as
          alças para redimensionar e girar.
        </PanelEmptyState>
      )}
    </Panel>
  );
}
