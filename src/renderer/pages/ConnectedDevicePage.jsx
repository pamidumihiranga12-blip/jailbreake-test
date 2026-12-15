import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  RefreshCw,
  BatteryCharging,
  Battery,
  Eye,
  EyeOff,
  Download,
  ShieldCheck,
  History,
  Cpu,
  Usb,
  AlertTriangle,
} from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ProgressBar } from '../components/common/ProgressBar.jsx';
import { AlertBanner } from '../components/common/AlertBanner.jsx';
import { CopyButton } from '../components/common/CopyButton.jsx';
import { api } from '../utils/api.js';
import { formatTimestamp, downloadBlobText } from '../utils/formatters.js';

function DeviceIllustration({ mode }) {
  const stroke =
    mode === 'normal'
      ? '#10B981'
      : mode === 'recovery'
        ? '#F59E0B'
        : mode === 'dfu'
          ? '#F43F5E'
          : '#475569';

  const screenText =
    mode === 'normal'
      ? 'CONNECTED'
      : mode === 'recovery'
        ? 'RECOVERY'
        : mode === 'dfu'
          ? 'DFU MODE'
          : 'NO USB';

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-borderSubtle bg-inset p-6">
      <svg viewBox="0 0 120 220" className="h-44 w-24" fill="none" aria-hidden="true">
        <rect x="10" y="8" width="100" height="204" rx="22" fill="#0D131D" stroke={stroke} strokeWidth="3" />
        <rect x="17" y="15" width="86" height="190" rx="16" fill="#070A0F" stroke="#1E2736" strokeWidth="1.5" />
        {/* Dynamic island / speaker */}
        <rect x="44" y="24" width="32" height="7" rx="3.5" fill="#182230" />
        {/* Status graphic */}
        {mode === 'normal' && (
          <g>
            <circle cx="60" cy="96" r="22" fill="rgba(16,185,129,0.1)" stroke="#10B981" strokeWidth="2" />
            <path d="M51 96L57 102L70 89" stroke="#34D399" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        {mode === 'recovery' && (
          <g>
            <circle cx="60" cy="96" r="22" fill="rgba(245,158,11,0.1)" stroke="#F59E0B" strokeWidth="2" />
            <path d="M60 85V99" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
            <circle cx="60" cy="107" r="2" fill="#FBBF24" />
          </g>
        )}
        {mode === 'dfu' && (
          <g>
            <rect x="38" y="76" width="44" height="40" rx="8" fill="rgba(244,63,94,0.08)" stroke="#F43F5E" strokeWidth="1.8" strokeDasharray="4 3" />
            <text x="60" y="100" textAnchor="middle" fill="#FB7185" fontSize="10" fontFamily="monospace" fontWeight="600">ROM</text>
          </g>
        )}
        {mode === 'disconnected' && (
          <g>
            <circle cx="60" cy="96" r="22" fill="rgba(100,116,139,0.08)" stroke="#475569" strokeWidth="1.8" strokeDasharray="4 4" />
            <path d="M52 88L68 104M68 88L52 104" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        )}
        <text x="60" y="142" textAnchor="middle" fill={stroke} fontSize="10" fontFamily="monospace" fontWeight="700" letterSpacing="1">
          {screenText}
        </text>
        <rect x="40" y="191" width="40" height="3.5" rx="2" fill="#2A364B" />
      </svg>
      <div className="mt-3 text-center text-[11px] text-slate-400">
        {mode === 'dfu'
          ? 'Screen stays black while in DFU SecureROM mode.'
          : mode === 'recovery'
            ? 'Device displays cable-to-computer icon in iBoot.'
            : mode === 'normal'
              ? 'USB link detected on host controller.'
              : 'Connect an authorized iPhone with a data cable.'}
      </div>
    </div>
  );
}

function TelemetryField({ label, value, unavailableReason, mono = false, badge = null, copyable = false }) {
  const missing = value === null || value === undefined || value === '';
  return (
    <div className="rounded-lg border border-borderSubtle bg-inset/75 p-3.5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
        <span>{label}</span>
        {badge}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        {missing ? (
          <span className="text-xs italic text-slate-500">Unavailable</span>
        ) : (
          <span className={`truncate text-sm font-semibold text-slate-100 ${mono ? 'font-mono tabular-nums' : ''}`}>
            {value}
          </span>
        )}
        {!missing && copyable && <CopyButton text={value} label="Copy" />}
      </div>
      {missing && unavailableReason && (
        <div className="mt-1 text-[11px] leading-snug text-slate-500">{unavailableReason}</div>
      )}
    </div>
  );
}

export function ConnectedDevicePage({ device, scanning, onScanDevice, onCheckConnected, onNotify }) {
  const [revealIds, setRevealIds] = useState(false);
  const [history, setHistory] = useState([]);
  const [exporting, setExporting] = useState(false);

  const loadHistory = async () => {
    const res = await api.device.history(15);
    if (res.ok) setHistory(res.history || []);
  };

  useEffect(() => {
    loadHistory();
  }, [device?.scannedAt]);

  const handleToggleReveal = async () => {
    const next = !revealIds;
    setRevealIds(next);
    await onScanDevice({ redactSensitive: !next, manual: false });
  };

  const handleExportDiagnostics = async () => {
    setExporting(true);
    try {
      const res = await api.device.exportDiagnostics({ includeRawIdentifiers: false });
      if (!res.ok) {
        onNotify('err', res.error || 'Failed to export diagnostic report.');
      } else if (res.report) {
        downloadBlobText(
          JSON.stringify(res.report, null, 2),
          `ios-jb-assistant-diagnostics-${new Date().toISOString().slice(0, 10)}.json`
        );
        onNotify('ok', 'Redacted diagnostic report downloaded.');
      } else if (!res.canceled) {
        onNotify('ok', `Redacted diagnostic report saved to ${res.savedPath}`);
      }
    } finally {
      setExporting(false);
    }
  };

  const reasons = device?.unavailableReasons || {};
  const modeTone = !device?.connected
    ? 'muted'
    : device.connectionMode === 'normal'
      ? 'ok'
      : device.connectionMode === 'recovery'
        ? 'warn'
        : 'err';

  return (
    <div className="space-y-6">
      <Card
        title="Connected iPhone Inspector"
        subtitle={
          device?.scannedAt
            ? `Last real hardware scan: ${formatTimestamp(device.scannedAt)}`
            : 'Click Scan USB to query real connected hardware'
        }
        icon={Smartphone}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleReveal}
              disabled={!device?.connected}
              className="btn-ghost text-xs"
              title="Show or mask UDID, Serial, and ECID for your authorized device"
            >
              {revealIds ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{revealIds ? 'Mask IDs' : 'Reveal IDs'}</span>
            </button>
            <button type="button" onClick={handleExportDiagnostics} disabled={exporting} className="btn-secondary text-xs">
              <Download className="h-3.5 w-3.5" />
              <span>Export Diagnostics</span>
            </button>
            <button type="button" onClick={() => onScanDevice({ redactSensitive: !revealIds, manual: true })} disabled={scanning} className="btn-primary text-xs">
              <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Scanning…' : 'Scan USB'}</span>
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <DeviceIllustration mode={device?.connectionMode || 'disconnected'} />

          <div className="space-y-4 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borderSubtle bg-inset/60 px-4 py-3">
              <div>
                <div className="text-base font-semibold text-white">
                  {device?.modelName || (device?.connected ? 'Unidentified Apple Device' : 'No iPhone Connected')}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {device?.usbModeLabel || device?.connectionLabel || 'Connect via USB and click Scan USB'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={modeTone} dot>
                  {device?.connectionLabel || 'Not Scanned'}
                </StatusBadge>
                {device?.productType && device?.iosVersion && (
                  <button
                    type="button"
                    onClick={() => onCheckConnected(device)}
                    className="btn-primary px-2.5 py-1 text-xs"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Check Compatibility
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <TelemetryField
                label="iPhone Model"
                value={device?.modelName}
                unavailableReason={reasons.model}
              />
              <TelemetryField
                label="Device Identifier"
                value={device?.productType}
                mono
                copyable
                unavailableReason={reasons.productType}
              />
              <TelemetryField
                label="iOS Version"
                value={device?.iosVersion}
                mono
                unavailableReason={reasons.iosVersion}
              />
              <TelemetryField
                label="Build Number"
                value={device?.buildNumber}
                mono
                copyable
                unavailableReason={reasons.buildNumber}
              />
              <TelemetryField
                label="SoC / Architecture"
                value={device?.soc ? `${device.soc} (${device.architecture || 'arm64'})` : device?.architecture}
                unavailableReason="Resolved automatically once ProductType is retrieved."
              />
              <TelemetryField
                label="Connection Status"
                value={device?.connectionLabel || 'Not Scanned'}
                badge={<StatusBadge tone={modeTone}>{device?.connectionMode?.toUpperCase() || 'IDLE'}</StatusBadge>}
              />
              <TelemetryField
                label="Recovery Mode"
                value={
                  !device
                    ? null
                    : device.recoveryModeStatus === 'active'
                      ? 'ACTIVE (iBoot)'
                      : device.recoveryModeStatus === 'inactive'
                        ? 'Inactive'
                        : null
                }
                badge={
                  device?.recoveryModeStatus === 'active' ? (
                    <StatusBadge tone="warn">iBoot</StatusBadge>
                  ) : null
                }
                unavailableReason="Cannot determine until USB probe detects a device."
              />
              <TelemetryField
                label="DFU Mode"
                value={
                  !device
                    ? null
                    : device.dfuModeStatus === 'active'
                      ? 'ACTIVE (SecureROM)'
                      : device.dfuModeStatus === 'inactive'
                        ? 'Inactive'
                        : null
                }
                badge={
                  device?.dfuModeStatus === 'active' ? (
                    <StatusBadge tone="err">DFU</StatusBadge>
                  ) : null
                }
                unavailableReason="Cannot determine until USB probe detects a device."
              />
              <TelemetryField
                label="Jailbreak Status"
                value="Unverified"
                badge={<StatusBadge tone="muted">Honest Check</StatusBadge>}
              />
            </div>

            {/* Battery bar */}
            <div className="rounded-lg border border-borderSubtle bg-inset/75 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  {device?.battery?.isCharging ? (
                    <BatteryCharging className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <Battery className="h-4 w-4 text-slate-400" />
                  )}
                  <span>Battery Status</span>
                </div>
                {device?.battery?.available ? (
                  <span className="font-mono text-xs text-slate-200 tabular-nums">
                    {device.battery.percent}%
                    {device.battery.isCharging === true ? ' · Charging' : device.battery.isCharging === false ? ' · Discharging' : ''}
                  </span>
                ) : (
                  <StatusBadge tone="muted">Unavailable</StatusBadge>
                )}
              </div>
              {device?.battery?.available ? (
                <ProgressBar
                  className="mt-2.5"
                  value={device.battery.percent}
                  tone={device.battery.percent >= 50 ? 'ok' : device.battery.percent >= 20 ? 'warn' : 'err'}
                />
              ) : (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {reasons.battery || 'Battery telemetry requires Normal Mode with a trusted pairing and libimobiledevice.'}
                </p>
              )}
            </div>

            {/* Sensitive identifiers (masked by default) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <TelemetryField
                label={revealIds ? 'UDID (Revealed)' : 'UDID (Masked)'}
                value={device?.identifiers?.udid}
                mono
                unavailableReason="Available only when connected via usbmuxd / libimobiledevice."
              />
              <TelemetryField
                label={revealIds ? 'Serial Number (Revealed)' : 'Serial Number (Masked)'}
                value={device?.identifiers?.serialNumber}
                mono
                unavailableReason="Requires lockdownd pairing (Normal mode) or irecovery (Recovery)."
              />
              <TelemetryField
                label={revealIds ? 'ECID (Revealed)' : 'ECID (Masked)'}
                value={device?.identifiers?.ecid}
                mono
                unavailableReason="Requires lockdownd pairing or irecovery."
              />
            </div>

            <AlertBanner tone="info" title="Why Jailbreak Status Shows 'Unverified'">
              {device?.jailbreakStatusNote ||
                'Standard USB lockdownd telemetry cannot reliably verify whether an iPhone is jailbroken without intrusive on-device access. This application never assumes or fabricates jailbreak state.'}
            </AlertBanner>
          </div>
        </div>
      </Card>

      {/* Diagnostics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Windows / Host Backend Diagnostics" subtitle="Actual probe results for every detection layer" icon={Usb}>
          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-borderSubtle bg-inset p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">USB PnP / lsusb Probe</span>
                <StatusBadge tone={device?.diagnostics?.usbProbe?.available ? 'ok' : 'warn'}>
                  {device?.diagnostics?.usbProbe?.available ? 'Active' : 'Unavailable'}
                </StatusBadge>
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-400">
                Method: {device?.diagnostics?.usbProbe?.method || 'Not run'}
              </div>
              {device?.diagnostics?.usbProbe?.error && (
                <div className="mt-1 text-amber-300/90">{device.diagnostics.usbProbe.error}</div>
              )}
            </div>

            <div className="rounded-lg border border-borderSubtle bg-inset p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Apple usbmuxd Protocol Client</span>
                <StatusBadge tone={device?.diagnostics?.usbmuxd?.available ? 'ok' : 'warn'}>
                  {device?.diagnostics?.usbmuxd?.available ? 'Connected' : 'Not Running'}
                </StatusBadge>
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-400">
                Endpoint: {device?.diagnostics?.usbmuxd?.endpoint || '127.0.0.1:27015'}
              </div>
              {device?.diagnostics?.usbmuxd?.error && (
                <div className="mt-1 text-slate-400">{device.diagnostics.usbmuxd.error}</div>
              )}
            </div>

            <div className="rounded-lg border border-borderSubtle bg-inset p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">libimobiledevice & irecovery CLI</span>
                <StatusBadge
                  tone={
                    device?.diagnostics?.libimobiledevice?.ideviceInfoAvailable ? 'ok' : 'muted'
                  }
                >
                  {device?.diagnostics?.libimobiledevice?.ideviceInfoAvailable ? 'Installed' : 'Optional'}
                </StatusBadge>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <StatusBadge tone={device?.diagnostics?.libimobiledevice?.ideviceIdAvailable ? 'ok' : 'muted'}>
                  idevice_id: {device?.diagnostics?.libimobiledevice?.ideviceIdAvailable ? 'OK' : 'Missing'}
                </StatusBadge>
                <StatusBadge tone={device?.diagnostics?.libimobiledevice?.ideviceInfoAvailable ? 'ok' : 'muted'}>
                  ideviceinfo: {device?.diagnostics?.libimobiledevice?.ideviceInfoAvailable ? 'OK' : 'Missing'}
                </StatusBadge>
                <StatusBadge tone={device?.diagnostics?.libimobiledevice?.irecoveryAvailable ? 'ok' : 'muted'}>
                  irecovery: {device?.diagnostics?.libimobiledevice?.irecoveryAvailable ? 'OK' : 'Missing'}
                </StatusBadge>
              </div>
              {device?.diagnostics?.libimobiledevice?.error && (
                <div className="mt-2 flex items-start gap-1.5 text-amber-300/90">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{device.diagnostics.libimobiledevice.error}</span>
                </div>
              )}
            </div>
          </div>
        </Card>

        <Card title="Connection Requirements (Windows 10/11)" subtitle="Setup steps for complete hardware telemetry" icon={Cpu}>
          <ol className="space-y-3 text-xs leading-relaxed text-slate-300">
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/15 font-mono text-[10px] font-bold text-sky-400">1</span>
              <span>Install <strong>Apple Devices</strong> (Microsoft Store) or standalone <strong>iTunes</strong> so Windows receives Apple Mobile Device Service (<code>127.0.0.1:27015</code>) and USB drivers.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/15 font-mono text-[10px] font-bold text-sky-400">2</span>
              <span>For full lockdownd metadata (model, iOS version, build number, battery level), install <strong>libimobiledevice</strong> Windows binaries and add them to <code>PATH</code> or configure the folder in <strong>Settings</strong>.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/15 font-mono text-[10px] font-bold text-sky-400">3</span>
              <span>Connect your iPhone directly to a motherboard USB-A port, unlock it, and tap <strong>Trust This Computer</strong> when prompted.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/15 font-mono text-[10px] font-bold text-sky-400">4</span>
              <span>Recovery Mode (<code>VID_05AC&amp;PID_1281</code>) and DFU Mode (<code>VID_05AC&amp;PID_1227</code>) are detected directly via built-in Windows PnP even without libimobiledevice.</span>
            </li>
          </ol>
        </Card>
      </div>

      {/* Detection History */}
      <Card
        title="Device Detection History"
        subtitle="Real connected-device detections logged in SQLite (empty until a real iPhone is detected)"
        icon={History}
        bodyClassName="overflow-x-auto"
      >
        {history.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No real device detections have been recorded yet. Connect an authorized iPhone and click Scan USB.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-borderSubtle bg-inset/50 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Detected At</th>
                <th className="px-3 py-2.5">Model</th>
                <th className="px-3 py-2.5">Identifier</th>
                <th className="px-3 py-2.5">iOS / Build</th>
                <th className="px-3 py-2.5">Mode</th>
                <th className="px-5 py-2.5">Backend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borderSubtle">
              {history.map((h) => (
                <tr key={h.id} className="hover:bg-white/[0.02]">
                  <td className="whitespace-nowrap px-5 py-2.5 font-mono text-slate-400">{formatTimestamp(h.detected_at)}</td>
                  <td className="px-3 py-2.5 text-slate-200">{h.model_name || 'Unknown'}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-300">{h.product_type || '—'}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-300">
                    {h.ios_version || '—'}{h.build_number ? ` (${h.build_number})` : ''}
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge tone={h.connection_mode === 'normal' ? 'ok' : 'warn'}>{h.connection_mode.toUpperCase()}</StatusBadge>
                  </td>
                  <td className="px-5 py-2.5 text-slate-400">{h.backend_used}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
