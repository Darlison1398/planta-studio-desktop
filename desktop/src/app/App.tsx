import { Tooltip } from 'radix-ui';
import { EditorScreen } from '@/features/editor/EditorScreen';

export function App() {
  return (
    <Tooltip.Provider delayDuration={400}>
      <EditorScreen />
    </Tooltip.Provider>
  );
}
