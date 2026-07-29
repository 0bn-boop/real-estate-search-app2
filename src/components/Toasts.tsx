import { useAppStore } from '../store/useAppStore';

/** FR-2.7 / NFR-8: API 失敗時のトースト通知。地図の操作は妨げない */
export function Toasts() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-3"
      role="region"
      aria-label="通知"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.level === 'error' ? 'alert' : 'status'}
          className={[
            'pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-lg border px-3.5 py-2.5 text-sm shadow-lg',
            toast.level === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : toast.level === 'success'
                ? 'border-green-200 bg-green-50 text-green-900'
                : 'border-slate-200 bg-white text-slate-800',
          ].join(' ')}
        >
          <span className="flex-1 leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="通知を閉じる"
            className="shrink-0 text-lg leading-none text-slate-400 hover:text-slate-700"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
