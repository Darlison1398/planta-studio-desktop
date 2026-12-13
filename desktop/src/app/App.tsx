import { Tooltip } from 'radix-ui';
import { Notifications } from '@/components/feedback/Notifications';
import { EditorScreen } from '@/features/editor/EditorScreen';
import { ShortcutsDialog } from '@/features/editor/shortcuts/ShortcutsDialog';

export function App() {
  return (
    <Tooltip.Provider delayDuration={400}>
      <EditorScreen />
      <Notifications />
      <ShortcutsDialog />
    </Tooltip.Provider>
  );
}
