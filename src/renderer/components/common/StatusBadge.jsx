import React from 'react';

const TONE_MAP = {
  ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  warn: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  err: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  info: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  muted: 'border-slate-600/40 bg-slate-500/10 text-slate-300',
  purple: 'border-indigo-400/30 bg-indigo-500/10 text-indigo-300',
};

const DOT_MAP = {
  ok: 'bg-emerald-400',
  warn: 'bg-amber-400',
  err: 'bg-rose-400',
  info: 'bg-sky-400',
  muted: 'bg-slate-400',
  purple: 'bg-indigo-400',
};

export function StatusBadge({ tone = 'muted', dot = false, children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-wide ${TONE_MAP[tone] || TONE_MAP.muted} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOT_MAP[tone] || DOT_MAP.muted}`} />}
      {children}
    </span>
  );
}
