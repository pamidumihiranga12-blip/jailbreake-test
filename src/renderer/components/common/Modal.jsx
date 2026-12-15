import React, { useEffect } from 'react';
import { X, AlertTriangle } from 'lucide-react';

export function Modal({ open, title, tone = 'warn', onClose, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const iconColor =
    tone === 'err'
      ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
      : tone === 'info'
        ? 'text-sky-400 bg-sky-500/10 border-sky-500/30'
        : 'text-amber-400 bg-amber-500/10 border-amber-500/30';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-borderStrong bg-surface shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-borderSubtle px-5 py-4">
          <div className="flex items-center gap-3">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${iconColor}`}>
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
            <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-white/5 hover:text-slate-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4 text-sm text-slate-300">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-borderSubtle bg-inset/50 px-5 py-3.5 rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
