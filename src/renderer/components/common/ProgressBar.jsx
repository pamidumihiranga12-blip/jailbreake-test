import React from 'react';

const BAR_COLORS = {
  info: 'bg-sky-400',
  ok: 'bg-emerald-400',
  warn: 'bg-amber-400',
  err: 'bg-rose-400',
};

export function ProgressBar({ value = 0, tone = 'info', indeterminate = false, label, sublabel, className = '' }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className={className}>
      {(label || sublabel) && (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300">{label}</span>
          <span className="font-mono tabular-nums text-slate-400">
            {sublabel || (indeterminate ? 'Working…' : `${clamped}%`)}
          </span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full border border-borderSubtle bg-inset">
        {indeterminate ? (
          <div className={`animate-indeterminate h-full w-1/3 rounded-full ${BAR_COLORS[tone] || BAR_COLORS.info}`} />
        ) : (
          <div
            className={`h-full rounded-full transition-all duration-300 ${BAR_COLORS[tone] || BAR_COLORS.info}`}
            style={{ width: `${clamped}%` }}
          />
        )}
      </div>
    </div>
  );
}
