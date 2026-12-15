import React from 'react';

export function Card({ title, subtitle, icon: Icon, actions, className = '', bodyClassName = '', children }) {
  return (
    <section
      className={`rounded-xl border border-borderSubtle bg-card shadow-panel transition-colors ${className}`}
    >
      {(title || actions) && (
        <header className="flex items-start justify-between gap-4 border-b border-borderSubtle px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-borderStrong/60 bg-inset text-sky-400">
                <Icon className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              {title && <h2 className="truncate text-sm font-semibold text-slate-100">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClassName || 'p-5'}>{children}</div>
    </section>
  );
}
