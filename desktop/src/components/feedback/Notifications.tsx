import { X } from 'lucide-react';
import { Toast } from 'radix-ui';
import { useNotificationStore } from '@/stores/notificationStore';

/** Exibe as notificações da store no canto inferior direito. */
export function Notifications() {
  const notifications = useNotificationStore((s) => s.notifications);
  const dismiss = useNotificationStore((s) => s.dismiss);

  return (
    <Toast.Provider swipeDirection="right" duration={6000}>
      {notifications.map((n) => (
        <Toast.Root
          key={n.id}
          type={n.kind === 'error' ? 'foreground' : 'background'}
          onOpenChange={(open) => {
            if (!open) dismiss(n.id);
          }}
          className={`flex items-start gap-3 rounded border bg-panel p-3 shadow-xl ${
            n.kind === 'error' ? 'border-red-500/50' : 'border-line'
          }`}
        >
          <div className="min-w-0 flex-1">
            <Toast.Title className="text-xs font-semibold">{n.title}</Toast.Title>
            {n.description && (
              <Toast.Description className="mt-1 text-xs text-muted">
                {n.description}
              </Toast.Description>
            )}
            {n.action && (
              <Toast.Action
                altText={n.action.label}
                onClick={n.action.run}
                className="mt-2 rounded border border-line px-2 py-1 text-xs text-fg hover:bg-hover"
              >
                {n.action.label}
              </Toast.Action>
            )}
          </div>
          <Toast.Close aria-label="Fechar" className="text-muted hover:text-fg">
            <X size={14} aria-hidden />
          </Toast.Close>
        </Toast.Root>
      ))}
      <Toast.Viewport className="fixed bottom-10 left-1/2 z-50 flex w-80 -translate-x-1/2 flex-col gap-2 outline-none" />
    </Toast.Provider>
  );
}
