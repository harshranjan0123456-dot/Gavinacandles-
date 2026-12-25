import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  message: string;
  tone?: 'success' | 'error' | 'info';
}

interface ToastProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export default function ToastContainer({ toasts, onDismiss }: ToastProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 w-[calc(100%-24px)] max-w-md pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === 'error' ? AlertCircle : t.tone === 'info' ? Info : CheckCircle2;
        const accent =
          t.tone === 'error'
            ? 'text-red-300'
            : t.tone === 'info'
              ? 'text-[#e5c27b]'
              : 'text-emerald-300';
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-3 rounded-lg border border-white/10 bg-[#1f1a17] px-4 py-3 text-sm text-[#faf8f5] shadow-xl animate-slide-up"
          >
            <Icon className={`h-4 w-4 shrink-0 ${accent}`} />
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[#c5bbb0] hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
