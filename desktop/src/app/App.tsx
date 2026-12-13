import { Tooltip } from 'radix-ui';
import { Notifications } from '@/components/feedback/Notifications';
import { EditorScreen } from '@/features/editor/EditorScreen';
import { ShortcutsDialog } from '@/features/editor/shortcuts/ShortcutsDialog';
import { HomeScreen } from '@/features/projects/HomeScreen';
import { useProjectStore } from '@/stores/projectStore';

export function App() {
  const isEditing = useProjectStore((s) => s.project !== null);
  return (
    <Tooltip.Provider delayDuration={400}>
      {isEditing ? <EditorScreen /> : <HomeScreen />}
      <Notifications />
      <ShortcutsDialog />
    </Tooltip.Provider>
  );
}
