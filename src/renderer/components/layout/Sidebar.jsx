import React from 'react';
import {
  LayoutDashboard,
  Smartphone,
  ShieldCheck,
  Wrench,
  HardDriveDownload,
  BookOpen,
  ScrollText,
  Settings,
  Lock,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'device', label: 'Connected Device', icon: Smartphone },
  { id: 'compatibility', label: 'Compatibility Checker', icon: ShieldCheck },
  { id: 'tools', label: 'Jailbreak Tools', icon: Wrench },
  { id: 'backup', label: 'Backup & Recovery', icon: HardDriveDownload },
  { id: 'docs', label: 'Documentation', icon: BookOpen },
  { id: 'logs', label: 'Logs', icon: ScrollText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ activePage, onNavigate, device, appInfo }) {
  const connColor = !device || !device.connected
    ? 'bg-slate-500'
    : device.connectionMode === 'normal'
      ? 'bg-emerald-400'
      : 'bg-amber-400';

  const connText = !device
    ? 'Not scanned yet'
    : device.connected
      ? device.modelName || device.connectionLabel
      : 'No iPhone detected';

  return (
    <aside className="flex h-full w-[268px] shrink-0 flex-col border-r border-borderSubtle bg-surface">
      {/* Brand header */}
      <div className="flex items-center gap-2.5 border-b border-borderSubtle px-4 py-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-gradient-to-br from-sky-500/20 to-emerald-500/10">
          <svg viewBox="0 0 64 64" className="h-6 w-6" fill="none" aria-hidden="true">
            <path
              d="M32 7L53 16V33C53 45.8 44 55.6 32 59C20 55.6 11 45.8 11 33V16L32 7Z"
              stroke="#38BDF8"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <rect x="24" y="19" width="16" height="27" rx="3.5" stroke="#7DD3FC" strokeWidth="2.4" />
            <path
              d="M27.8 33L31 36.2L36.8 29.8"
              stroke="#10B981"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="min-w-0">
          <div className="whitespace-nowrap text-[13.5px] font-semibold tracking-tight text-slate-100">
            iOS Jailbreak Assistant
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
            <span className="font-mono">v{appInfo?.version || '1.0.0'}</span>
            <span>·</span>
            <span>Research Edition</span>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`group flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition ${
                active
                  ? 'border border-sky-400/25 bg-accent-muted text-sky-200 shadow-sm'
                  : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-sky-400' : 'text-slate-500 group-hover:text-slate-300'
                }`}
              />
              <span className="truncate">{item.label}</span>
              {item.id === 'device' && (
                <span className={`ml-auto h-2 w-2 rounded-full ${connColor}`} title={connText} />
              )}
            </button>
          );
        })}
      </nav>

      {/* Live device pill + compliance footer */}
      <div className="space-y-2.5 border-t border-borderSubtle p-3">
        <button
          type="button"
          onClick={() => onNavigate('device')}
          className="flex w-full items-center gap-2.5 rounded-lg border border-borderSubtle bg-inset px-3 py-2 text-left transition hover:border-borderStrong"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${connColor}`} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] font-medium text-slate-200">{connText}</div>
            <div className="truncate text-[10px] text-slate-500">
              {device?.connected
                ? `${device.iosVersion ? `iOS ${device.iosVersion}` : device.connectionMode.toUpperCase()}`
                : 'Click to inspect USB backends'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 px-1 text-[10px] text-slate-500">
          <Lock className="h-3 w-3 shrink-0 text-emerald-500/80" />
          <span className="leading-tight">Authorized device maintenance only · No bypasses</span>
        </div>
      </div>
    </aside>
  );
}
