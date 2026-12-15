import React from 'react';
import {
  Smartphone,
  ShieldCheck,
  Wrench,
  HardDriveDownload,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Lock,
  Database,
  ScrollText,
} from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ProgressBar } from '../components/common/ProgressBar.jsx';
import { AlertBanner } from '../components/common/AlertBanner.jsx';
import { formatTimestamp } from '../utils/formatters.js';

export function DashboardPage({
  device,
  scanning,
  onScanDevice,
  tools,
  checklist,
  recentLogs,
  dbStats,
  onNavigate,
}) {
  const completedCount = checklist.filter((i) => i.completed).length;
  const checklistPct = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  const toolsWithHash = tools.filter((t) => t.primary_asset_sha256 || t.primary_asset_sha1).length;
  const activeTools = tools.filter((t) => t.status === 'active').length;

  const usbDiag = device?.diagnostics?.usbProbe;
  const muxDiag = device?.diagnostics?.usbmuxd;
  const libDiag = device?.diagnostics?.libimobiledevice;

  const backendRows = [
    {
      name: 'OS USB Probe (Normal / Recovery / DFU)',
      detail: usbDiag?.method || 'Not scanned yet',
      ok: Boolean(usbDiag?.available),
      note: usbDiag?.error || (usbDiag?.available ? `${usbDiag.devicesFound} Apple USB device(s)` : 'Run Scan USB'),
    },
    {
      name: 'Apple Mobile Device Service (usbmuxd)',
      detail: muxDiag?.endpoint || '127.0.0.1:27015 / /var/run/usbmuxd',
      ok: Boolean(muxDiag?.available),
      note: muxDiag?.error || (muxDiag?.available ? 'Daemon reachable' : 'Not detected'),
    },
    {
      name: 'libimobiledevice (idevice_id / ideviceinfo)',
      detail: 'Lockdownd model, iOS, build, battery',
      ok: Boolean(libDiag?.ideviceIdAvailable && libDiag?.ideviceInfoAvailable),
      note: libDiag?.ideviceInfoAvailable ? 'Ready' : 'Optional binary not found on PATH',
    },
    {
      name: 'libirecovery (irecovery -q)',
      detail: 'Recovery / DFU metadata query',
      ok: Boolean(libDiag?.irecoveryAvailable),
      note: libDiag?.irecoveryAvailable ? 'Ready' : 'Optional binary not found on PATH',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero overview banner */}
      <div className="relative overflow-hidden rounded-2xl border border-borderSubtle bg-gradient-to-br from-[#0F1725] via-card to-[#0B121D] p-6 shadow-panel">
        <div className="bg-grid-subtle pointer-events-none absolute inset-0 opacity-50" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <StatusBadge tone="info" dot>Authorized Research Workstation</StatusBadge>
              <StatusBadge tone="muted">
                SQLite · {dbStats?.counts?.compatibility_rules ?? 0} verified rules
              </StatusBadge>
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              iOS Jailbreak Assistant Control Center
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              Identify connected iPhones via real USB/usbmuxd/libimobiledevice probes, evaluate verified upstream
              compatibility rules with source citations, check official tool SHA-256 hashes, and prepare encrypted backups safely.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={onScanDevice} disabled={scanning} className="btn-primary">
              <RefreshCw className={`h-4 w-4 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Scanning USB…' : 'Detect Connected Device'}</span>
            </button>
            <button type="button" onClick={() => onNavigate('compatibility')} className="btn-secondary">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              <span>Check Compatibility</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('device')}
          className="group rounded-xl border border-borderSubtle bg-card p-4 text-left shadow-panel transition hover:border-borderStrong hover:bg-cardHover"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Connected Device</span>
            <Smartphone className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2.5 truncate text-lg font-semibold text-white">
            {device?.connected ? (device.modelName || 'Apple Device') : 'None Detected'}
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
            <span>
              {device?.connected
                ? device.iosVersion
                  ? `iOS ${device.iosVersion}`
                  : device.connectionLabel
                : 'Real USB probe idle/empty'}
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-sky-400" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('compatibility')}
          className="group rounded-xl border border-borderSubtle bg-card p-4 text-left shadow-panel transition hover:border-borderStrong hover:bg-cardHover"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Verified Rules</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2.5 text-lg font-semibold tabular-nums text-white">
            {dbStats?.counts?.compatibility_rules ?? 0}
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
            <span>Last verified {dbStats?.catalogVerifiedAt || '2026-12-15'}</span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tools')}
          className="group rounded-xl border border-borderSubtle bg-card p-4 text-left shadow-panel transition hover:border-borderStrong hover:bg-cardHover"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Trusted Tool Catalog</span>
            <Wrench className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2.5 text-lg font-semibold tabular-nums text-white">
            {activeTools} <span className="text-xs font-normal text-slate-400">active / {tools.length} total</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
            <span>{toolsWithHash} with upstream digest</span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-amber-400" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('backup')}
          className="group rounded-xl border border-borderSubtle bg-card p-4 text-left shadow-panel transition hover:border-borderStrong hover:bg-cardHover"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Backup Readiness</span>
            <HardDriveDownload className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2.5 text-lg font-semibold tabular-nums text-white">
            {completedCount} / {checklist.length} <span className="text-xs font-normal text-slate-400">steps</span>
          </div>
          <div className="mt-2">
            <ProgressBar value={checklistPct} tone={checklistPct === 100 ? 'ok' : 'info'} />
          </div>
        </button>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Detection backends readiness */}
        <Card
          title="Device Communication Backends"
          subtitle="Live status of local USB and Apple communication stacks (no mock data)"
          icon={Database}
          className="lg:col-span-3"
          actions={
            <button type="button" onClick={() => onNavigate('device')} className="btn-ghost text-xs">
              Open Inspector
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          <div className="divide-y divide-borderSubtle">
            {backendRows.map((row) => (
              <div key={row.name} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {row.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <span className="text-sm font-medium text-slate-100">{row.name}</span>
                  </div>
                  <div className="ml-6 mt-0.5 text-xs text-slate-400">{row.detail}</div>
                  <div className="ml-6 mt-0.5 text-[11px] text-slate-500">{row.note}</div>
                </div>
                <StatusBadge tone={row.ok ? 'ok' : 'muted'} className="shrink-0">
                  {row.ok ? 'Available' : 'Unavailable'}
                </StatusBadge>
              </div>
            ))}
          </div>
        </Card>

        {/* Security & Authorized Use */}
        <Card
          title="Security & Integrity Policy"
          subtitle="Strict non-circumvention guarantees enforced in code"
          icon={Lock}
          className="lg:col-span-2"
        >
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Zero passcode, iCloud Activation Lock, or MDM bypass features.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Sensitive identifiers (UDID, Serial, ECID) redacted by default in UI & logs.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Direct downloads restricted to official GitHub releases with automatic SHA-256 verification.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>Never claims a device is jailbroken without explicit authorized verification.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>No custom exploit payloads or automatic binary execution.</span>
            </li>
          </ul>
          <AlertBanner tone="info" className="mt-4">
            Windows users preparing <strong>palera1n</strong> for A9–A11 devices should use the verified{' '}
            <strong>palen1x</strong> bootable USB ISO rather than VMs or WSL.
          </AlertBanner>
        </Card>
      </div>

      {/* Recent structured logs */}
      <Card
        title="Recent Application Logs"
        subtitle="Persisted in local SQLite database with automatic sensitive-data redaction"
        icon={ScrollText}
        actions={
          <button type="button" onClick={() => onNavigate('logs')} className="btn-ghost text-xs">
            View All Logs
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
        bodyClassName="overflow-x-auto"
      >
        {recentLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">No log entries recorded yet.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-borderSubtle bg-inset/50 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-2.5 font-medium">Timestamp</th>
                <th className="px-3 py-2.5 font-medium">Level</th>
                <th className="px-3 py-2.5 font-medium">Module</th>
                <th className="px-5 py-2.5 font-medium">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borderSubtle">
              {recentLogs.slice(0, 8).map((entry) => {
                const tone =
                  entry.level === 'error'
                    ? 'err'
                    : entry.level === 'warn'
                      ? 'warn'
                      : entry.level === 'debug'
                        ? 'muted'
                        : 'info';
                return (
                  <tr key={entry.id} className="hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-5 py-2.5 font-mono tabular-nums text-slate-400">
                      {formatTimestamp(entry.timestamp)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <StatusBadge tone={tone}>{entry.level.toUpperCase()}</StatusBadge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-300">
                      {entry.module}
                    </td>
                    <td className="px-5 py-2.5 text-slate-200">{entry.message}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
