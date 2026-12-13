import { create } from 'zustand';

export interface Notification {
  id: number;
  kind: 'error' | 'success';
  title: string;
  description?: string;
  /** Botão opcional no aviso (ex.: "Bloquear camada"). */
  action?: { label: string; run: () => void };
}

interface NotificationState {
  notifications: Notification[];
  notify: (notification: Omit<Notification, 'id'>) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

/** Mensagens curtas para o usuário (erros compreensíveis, confirmações). */
export const useNotificationStore = create<NotificationState>()((set) => ({
  notifications: [],
  notify: (notification) => {
    const id = nextId++;
    set((state) => ({ notifications: [...state.notifications, { ...notification, id }] }));
  },
  dismiss: (id) => {
    set((state) => ({ notifications: state.notifications.filter((n) => n.id !== id) }));
  },
}));
