import React from 'react';
import { AlertCircle, AlertTriangle, Info, CheckCircle2 } from 'lucide-react';

const STYLES = {
  err: {
    box: 'border-rose-500/35 bg-rose-500/10 text-rose-200',
    icon: AlertCircle,
    iconColor: 'text-rose-400',
  },
  warn: {
    box: 'border-amber-500/35 bg-amber-500/10 text-amber-200',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
  },
  info: {
    box: 'border-sky-500/30 bg-sky-500/10 text-sky-200',
    icon: Info,
    iconColor: 'text-sky-400',
  },
  ok: {
    box: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
  },
};

export function AlertBanner({ tone = 'info', title, children, action, className = '' }) {
  const s = STYLES[tone] || STYLES.info;
  const Icon = s.icon;
  return (
    <div className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs leading-relaxed ${s.box} ${className}`}>
      <div className="flex items-start gap-2.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${s.iconColor}`} />
        <div>
          {title && <div className="font-semibold text-white/95">{title}</div>}
          <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
