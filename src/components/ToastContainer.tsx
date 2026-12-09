import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/warehouse';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (!toasts.length) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2.5rem)]"
    >
      {toasts.map((t) => {
        const tone =
          t.type === 'error'
            ? 'bg-rose-700 text-white border-rose-800'
            : t.type === 'info'
              ? 'bg-slate-900 text-white border-slate-800'
              : 'bg-emerald-700 text-white border-emerald-800';
        const Icon =
          t.type === 'error' ? AlertCircle : t.type === 'info' ? Info : CheckCircle2;

        return (
          <div
            key={t.id}
            role="status"
            className={`${tone} border px-4 py-3 rounded-lg shadow-lg text-sm font-medium flex items-center justify-between gap-3`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="leading-snug">{t.text}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Fechar aviso"
              className="p-1 opacity-75 hover:opacity-100 rounded shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
