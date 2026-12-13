import { Panel, PanelEmptyState } from '@/components/ui/Panel';

export function PropertiesPanel() {
  return (
    <Panel title="Propriedades" className="flex-1">
      <PanelEmptyState>Nenhum elemento selecionado.</PanelEmptyState>
    </Panel>
  );
}
