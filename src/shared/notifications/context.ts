import { createContext, useContext } from 'react';

export type Tone = 'success' | 'error' | 'info';

export interface Notification {
  id: string;
  tone: Tone;
  message: string;
}

export type Notify = (message: string, tone?: Tone) => void;

export const NotifyContext = createContext<Notify | null>(null);

export function useNotify(): Notify {
  const notify = useContext(NotifyContext);
  if (!notify) throw new Error('useNotify must be used inside NotificationProvider');
  return notify;
}
