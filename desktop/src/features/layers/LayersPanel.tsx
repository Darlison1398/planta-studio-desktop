import { Panel, PanelEmptyState } from '@/components/ui/Panel';

export function LayersPanel() {
  return (
    <Panel title="Camadas" className="h-64 border-t border-line">
      <PanelEmptyState>O documento ainda não tem camadas.</PanelEmptyState>
    </Panel>
  );
}
