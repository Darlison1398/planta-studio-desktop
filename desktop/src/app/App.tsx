import { Tooltip } from 'radix-ui';
import { useEffect } from 'react';
import { Notifications } from '@/components/feedback/Notifications';
import { EditorScreen } from '@/features/editor/EditorScreen';
import { ShortcutsDialog } from '@/features/editor/shortcuts/ShortcutsDialog';
import { startAutosave } from '@/features/projects/autosave';
import { installCloseGuard } from '@/features/projects/closeGuard';
import { HomeScreen } from '@/features/projects/HomeScreen';
import { useProjectStore } from '@/stores/projectStore';

export function App() {
  const isEditing = useProjectStore((s) => s.project !== null);
  useEffect(() => installCloseGuard(), []);
  useEffect(() => (isEditing ? startAutosave() : undefined), [isEditing]);
  return (
    <Tooltip.Provider delayDuration={400}>
      {isEditing ? <EditorScreen /> : <HomeScreen />}
      <Notifications />
      <ShortcutsDialog />
    </Tooltip.Provider>
  );
}
