import { createContext, ReactNode, useCallback, useContext, useState } from 'react';
import { CheckCircle2, Info, Sparkles, X, AlertTriangle } from 'lucide-react';

export type ToastKind = 'success' | 'info' | 'warning' | 'error' | 'milestone';

export interface ToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  description?: string;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>, durationMs?: number) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>, durationMs = 4200) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
      if (durationMs > 0) {
        window.setTimeout(() => dismissToast(id), durationMs);
      }
    },
    [dismissToast],
  );

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed right-4 bottom-4 z-[90] flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => {
          const border =
            t.kind === 'error'
              ? 'rgba(239, 83, 80, 0.45)'
              : t.kind === 'success'
                ? 'rgba(88, 185, 138, 0.45)'
                : t.kind === 'milestone'
                  ? 'rgba(255, 154, 54, 0.55)'
                  : 'var(--fc-border-strong)';

          return (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto flex items-start gap-2.5 rounded-[12px] border p-3 shadow-2xl backdrop-blur-xl transition-all duration-150"
              style={{
                backgroundColor: 'var(--fc-bg-surface-solid)',
                borderColor: border,
                boxShadow: 'var(--fc-shadow-nav)',
              }}
            >
              {t.kind === 'success' && (
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-success)' }} />
              )}
              {t.kind === 'milestone' && (
                <Sparkles size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-accent)' }} />
              )}
              {(t.kind === 'error' || t.kind === 'warning') && (
                <AlertTriangle
                  size={16}
                  className="mt-0.5 shrink-0"
                  style={{ color: t.kind === 'error' ? 'var(--fc-danger)' : 'var(--fc-warning)' }}
                />
              )}
              {t.kind === 'info' && (
                <Info size={16} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-accent-light)' }} />
              )}

              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                  {t.title}
                </p>
                {t.description && (
                  <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
                    {t.description}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="rounded p-1 hover:bg-white/5"
                style={{ color: 'var(--fc-text-muted)' }}
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useOptionalToast(): ToastContextValue {
  return (
    useContext(ToastContext) ?? {
      pushToast: () => {},
      dismissToast: () => {},
    }
  );
}
