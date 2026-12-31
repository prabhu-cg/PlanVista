import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { NotifyContext, type Notification, type Notify } from './context';

const DISMISS_AFTER_MS = 5000;

const toneClass = {
  success: 'border-success',
  error: 'border-danger',
  info: 'border-hairline-strong',
} as const;

function Toast({ item, onDismiss }: { item: Notification; onDismiss: (id: string) => void }) {
  useEffect(() => {
    // Errors stay until dismissed so they can be read in full.
    if (item.tone === 'error') return;
    const timer = setTimeout(() => onDismiss(item.id), DISMISS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [item, onDismiss]);

  return (
    <div
      className={`pointer-events-auto flex items-start gap-4 rounded-menu border bg-card p-4 text-ink-strong ${toneClass[item.tone]}`}
    >
      <p className="flex-1 text-sm">{item.message}</p>
      <button type="button" className="text-sm underline" onClick={() => onDismiss(item.id)}>
        Dismiss
      </button>
    </div>
  );
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Notification[]>([]);

  const notify = useCallback<Notify>((message, tone = 'info') => {
    setItems((current) => [...current.slice(-2), { id: crypto.randomUUID(), tone, message }]);
  }, []);

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 ml-auto flex max-w-sm flex-col gap-2"
      >
        {items.map((item) => (
          <Toast key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </NotifyContext.Provider>
  );
}
