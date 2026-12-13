import { ContextMenu } from 'radix-ui';
import type { ReactNode } from 'react';
import { useSelection } from '../selection/useSelection';
import { getAction, isActionEnabled, shortcutText } from '../shortcuts/actions';

/** Itens do menu: ids de ações; null = separador. */
const WITH_SELECTION = [
  'calibrate-image',
  'duplicate',
  'delete',
  null,
  'bring-forward',
  'send-backward',
  null,
  'fit-selection',
  'select-all',
];
const WITHOUT_SELECTION = ['select-all', 'fit-all', 'zoom-reset', null, 'undo', 'redo'];

function MenuItem({ actionId }: { actionId: string }) {
  const action = getAction(actionId);
  return (
    <ContextMenu.Item
      disabled={!isActionEnabled(action)}
      onSelect={() => {
        action.run();
      }}
      className="flex h-7 cursor-default items-center justify-between gap-6 rounded px-2 text-xs outline-none data-disabled:text-muted/60 data-highlighted:bg-accent data-highlighted:text-white"
    >
      <span>{action.label}</span>
      <span className="text-[11px] text-muted">{shortcutText(action)}</span>
    </ContextMenu.Item>
  );
}

/**
 * Menu do botão direito sobre o canvas. Os itens são ações do registro (mesmos
 * rótulos e atalhos do teclado). Quem decide o que fica selecionado antes de abrir
 * é o Stage (onContextMenu em EditorCanvas).
 */
export function CanvasContextMenu({ children }: { children: ReactNode }) {
  const selection = useSelection();
  // "Calibrar escala" só aparece com uma imagem selecionada.
  const items = (selection.length > 0 ? WITH_SELECTION : WITHOUT_SELECTION).filter(
    (id) => id !== 'calibrate-image' || isActionEnabled(getAction(id)),
  );

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="z-50 min-w-56 rounded-md border border-line bg-panel p-1 shadow-xl">
          {items.map((id, index) =>
            id === null ? (
              <ContextMenu.Separator key={`sep-${String(index)}`} className="my-1 h-px bg-line" />
            ) : (
              <MenuItem key={id} actionId={id} />
            ),
          )}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
