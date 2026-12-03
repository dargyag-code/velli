'use client';

import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { TOAST_EVENT_NAME, type ToastPayload } from '@/lib/toast';

const DURATION = 2600;

export default function ToastHost() {
  const [toasts, setToasts] = useState<ToastPayload[]>([]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const t = (ev as CustomEvent<ToastPayload>).detail;
      setToasts((prev) => [...prev, t]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((p) => p.id !== t.id));
      }, DURATION);
    };
    window.addEventListener(TOAST_EVENT_NAME, handler);
    return () => window.removeEventListener(TOAST_EVENT_NAME, handler);
  }, []);

  const dismiss = (id: string) =>
    setToasts((prev) => prev.filter((p) => p.id !== id));

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed inset-x-0 bottom-28 z-[9999] flex flex-col items-center gap-2 px-4 pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const esError = t.kind === 'error';
        const icono =
          t.kind === 'success' ? (
            <CircleCheck size={16} aria-hidden="true" />
          ) : esError ? (
            <CircleAlert size={16} aria-hidden="true" />
          ) : (
            <Info size={16} aria-hidden="true" />
          );

        return (
          <div
            key={t.id}
            className={`flex items-center gap-2.5 pl-3.5 pr-2 py-2 rounded-control shadow-flotante pointer-events-auto velli-toast-enter max-w-sm ${
              esError ? 'bg-error text-white' : 'bg-tinta text-lienzo'
            }`}
          >
            <span className="shrink-0">{icono}</span>
            <span className="text-secundario font-semibold flex-1">{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="w-8 h-8 rounded-control bg-transparent border-0 text-current hover:bg-white/15 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              aria-label="Cerrar notificación"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
