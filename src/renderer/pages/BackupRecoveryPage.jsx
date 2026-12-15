import React, { useState, useEffect } from 'react';
import {
  HardDriveDownload,
  FolderSearch,
  FolderOpen,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  LifeBuoy,
} from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ProgressBar } from '../components/common/ProgressBar.jsx';
import { AlertBanner } from '../components/common/AlertBanner.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { api } from '../utils/api.js';
import { formatBytes, formatTimestamp } from '../utils/formatters.js';

const RECOVERY_GUIDES = {
  'faceid-modern': {
    label: 'iPhone 8, X, XS, 11–18 & SE (2nd/3rd gen)',
    recoverySteps: [
      'Connect the iPhone to your Windows PC with a trusted USB data cable and open Apple Devices or iTunes.',
      'Quickly press and release the Volume Up button.',
      'Quickly press and release the Volume Down button.',
      'Press and hold the Side (Power) button. Keep holding past the Apple logo until the computer + cable Recovery Mode screen appears.',
    ],
    dfuSteps: [
      'Connect the iPhone to your Windows PC with a USB-A cable (USB-C to Lightning may fail on older PCs).',
      'Quickly press and release Volume Up.',
      'Quickly press and release Volume Down.',
      'Hold the Side button for ~10 seconds until the screen turns completely black.',
      'While STILL holding Side, also hold Volume Down for 5 seconds.',
      'Release the Side button, but keep holding Volume Down for another 10 seconds. The screen MUST remain black — click Scan USB to verify DFU Mode (VID_05AC&PID_1227).',
    ],
    exitDfu: 'Quickly press Volume Up, quickly press Volume Down, then hold the Side button until the Apple logo appears.',
  },
  'home-haptic': {
    label: 'iPhone 7 & iPhone 7 Plus',
    recoverySteps: [
      'Connect the iPhone to your Windows PC via USB and open Apple Devices or iTunes.',
      'Press and hold both the Side (Power) button and Volume Down button at the same time.',
      'Keep holding both buttons past the Apple logo until the Recovery Mode screen appears.',
    ],
    dfuSteps: [
      'Connect the iPhone to your Windows PC using a USB-A to Lightning cable.',
      'Hold the Side button and Volume Down button together for 8–10 seconds.',
      'Release the Side button while continuing to hold Volume Down for 5–8 seconds.',
      'If the Apple logo or cable icon appears, start over. In DFU Mode the screen stays completely black.',
    ],
    exitDfu: 'Hold the Side button and Volume Down together until the Apple logo appears.',
  },
  'home-mechanical': {
    label: 'iPhone 6s, 6s Plus, SE (1st gen), 6 & 5s',
    recoverySteps: [
      'Connect the iPhone to your Windows PC via USB and open Apple Devices or iTunes.',
      'Press and hold the Home button and the Top (or Side) button simultaneously.',
      'Keep holding past the Apple logo until the Recovery Mode cable icon appears.',
    ],
    dfuSteps: [
      'Connect the iPhone to your Windows PC using a USB-A to Lightning cable.',
      'Hold both the Home button and the Side/Top button for 8–10 seconds.',
      'Release the Side/Top button while continuing to hold the Home button for 5–8 seconds.',
      'Screen must remain completely black — click Scan USB to confirm PID_1227.',
    ],
    exitDfu: 'Hold both the Home button and Side/Top button together until the Apple logo appears.',
  },
};

const TROUBLESHOOTING_ITEMS = [
  {
    q: 'Windows does not show the "Trust This Computer" prompt or lockdownd returns an error.',
    a: 'Ensure Apple Devices or standalone iTunes is installed so Apple Mobile Device Service is running. Unlock the iPhone, unplug/replug directly into a rear motherboard USB port, and reset location/privacy trust prompts on the device (Settings → General → Transfer or Reset iPhone → Reset → Reset Location & Privacy) if previously dismissed.',
  },
  {
    q: 'Device appears with a black screen vs. cable-to-computer icon — how do I tell DFU from Recovery?',
    a: 'Recovery Mode (iBoot, USB PID 1281) shows a cable pointing toward a laptop/computer on the screen. DFU Mode (SecureROM, USB PID 1227) keeps the display completely black with no logo or backlight. Click Scan USB to inspect the exact USB Product ID.',
  },
  {
    q: 'palera1n fails or times out inside VirtualBox, VMware, or WSL on Windows.',
    a: 'checkm8 requires raw low-level USB timing that virtual machines and WSL cannot reliably pass through. Use a bare-metal palen1x bootable USB drive instead, and prefer Intel USB controllers and USB-A to Lightning cables when available.',
  },
  {
    q: 'iPhone 11 / 12+ restore fails with Error 4013, 9, or 4005 in Apple Devices / iTunes.',
    a: 'These errors are most commonly caused by defective/charge-only USB cables, unpowered USB hubs, outdated Apple Devices/iTunes versions, or security software interrupting the restore stream. Test a genuine Apple cable in a direct rear USB port and ensure the PC stays awake.',
  },
  {
    q: 'After Dopamine userspace reboot on an older/repaired iPhone, the touchscreen stops responding.',
    a: 'Certain aftermarket replacement screens have firmware incompatibilities during userspace reboot. Force-reboot back into stock iOS to regain touch; Dopamine 3.0.12+ includes a workaround for some A10/A11 aftermarket panels.',
  },
  {
    q: 'iTunes backup shows "Not Encrypted" — why does encryption matter?',
    a: 'Unencrypted backups omit Health data, saved Wi-Fi passwords, Keychain items, and Safari history. Always enable "Encrypt local backup" and store the backup password safely — Apple cannot recover a forgotten backup password.',
  },
];

export function BackupRecoveryPage({ device, checklist, onToggleChecklist, onResetChecklist, onNotify }) {
  const [defaultDirs, setDefaultDirs] = useState([]);
  const [selectedDir, setSelectedDir] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [inspectResult, setInspectResult] = useState(null);
  const [inspectError, setInspectError] = useState('');

  const [guideLayout, setGuideLayout] = useState(device?.buttonLayout || 'faceid-modern');
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  // Explicit destructive-action modals
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreAcknowledged, setRestoreAcknowledged] = useState(false);
  const [resetChecklistModalOpen, setResetChecklistModalOpen] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await api.backup.listDefaultDirs();
      if (res.ok && res.directories) {
        setDefaultDirs(res.directories);
        const firstExisting = res.directories.find((d) => d.exists) || res.directories[0];
        if (firstExisting && !selectedDir) setSelectedDir(firstExisting.path);
      }
    })();
  }, []);

  useEffect(() => {
    if (device?.buttonLayout && RECOVERY_GUIDES[device.buttonLayout]) {
      setGuideLayout(device.buttonLayout);
    }
  }, [device?.buttonLayout]);

  const completedCount = checklist.filter((i) => i.completed).length;
  const pct = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  const handleBrowseDir = async () => {
    const res = await api.dialog.selectDir({ title: 'Select Apple MobileSync Backup Directory' });
    if (res.ok && !res.canceled && res.path) {
      setSelectedDir(res.path);
    } else if (!res.ok && res.error) {
      onNotify('info', res.error);
    }
  };

  const handleInspect = async (dirToScan) => {
    const target = dirToScan ?? selectedDir;
    setInspectError('');
    setInspecting(true);
    try {
      const res = await api.backup.inspectDir(target);
      if (!res.ok) {
        setInspectError(res.error || 'Backup inspection failed.');
        setInspectResult(null);
      } else {
        setInspectResult(res);
      }
    } finally {
      setInspecting(false);
    }
  };

  const activeGuide = RECOVERY_GUIDES[guideLayout] || RECOVERY_GUIDES['faceid-modern'];

  return (
    <div className="space-y-6">
      {/* Critical safety warning banner */}
      <AlertBanner
        tone="warn"
        title="Data-Loss Safety Notice"
        action={
          <button
            type="button"
            onClick={() => setRestoreModalOpen(true)}
            className="btn-danger px-3 py-1.5 text-xs"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Restore Guide</span>
          </button>
        }
      >
        Any restore, downgrade, or erase action permanently deletes all data on the iPhone. Always complete and verify
        an encrypted local backup before modifying an authorized device. Note: restoring via Apple Devices / iTunes
        generally updates to the latest Apple-signed iOS version.
      </AlertBanner>

      {/* Persisted Backup Preparation & Verification Checklist */}
      <Card
        title="Backup Preparation & Verification Checklist"
        subtitle={`${completedCount} of ${checklist.length} steps completed · Persisted in SQLite`}
        icon={HardDriveDownload}
        actions={
          <button
            type="button"
            onClick={() => setResetChecklistModalOpen(true)}
            className="btn-ghost text-xs"
            disabled={completedCount === 0}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        }
      >
        <ProgressBar
          value={pct}
          tone={pct === 100 ? 'ok' : pct >= 50 ? 'info' : 'warn'}
          label="Pre-flight Readiness"
          sublabel={`${pct}% (${completedCount}/${checklist.length})`}
          className="mb-4"
        />

        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
          {checklist.map((item) => (
            <label
              key={item.id}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                item.completed
                  ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
                  : 'border-borderSubtle bg-inset/70 hover:border-borderStrong'
              }`}
            >
              <input
                type="checkbox"
                checked={item.completed}
                onChange={(e) => onToggleChecklist(item.id, e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 bg-surface text-emerald-500 focus:ring-sky-500"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-xs font-medium ${item.completed ? 'text-emerald-200 line-through opacity-80' : 'text-slate-100'}`}>
                    {item.title}
                  </span>
                  {item.critical && !item.completed && (
                    <StatusBadge tone="warn">Critical</StatusBadge>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{item.description}</p>
                <div className="mt-1 text-[10px] uppercase tracking-wider text-slate-500">
                  Phase: {item.phase}
                  {item.updatedAt && ` · Checked ${formatTimestamp(item.updatedAt)}`}
                </div>
              </div>
            </label>
          ))}
        </div>
      </Card>

      {/* Real Local Backup Metadata Inspector */}
      <Card
        title="Local Apple Backup Metadata Inspector"
        subtitle="Reads ONLY Info.plist, Manifest.plist, and Status.plist (XML or binary) — never reads private user data"
        icon={FolderSearch}
      >
        {defaultDirs.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {defaultDirs.map((d) => (
              <button
                key={d.path}
                type="button"
                onClick={() => {
                  setSelectedDir(d.path);
                  handleInspect(d.path);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-borderSubtle bg-inset px-2.5 py-1.5 text-[11px] text-slate-300 transition hover:border-borderStrong hover:text-white"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${d.exists ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                <span>{d.label}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={selectedDir}
            onChange={(e) => setSelectedDir(e.target.value)}
            placeholder="C:\Users\<You>\Apple\MobileSync\Backup"
            className="panel-input font-mono text-xs"
          />
          <button type="button" onClick={handleBrowseDir} className="btn-secondary shrink-0 text-xs">
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Browse</span>
          </button>
          <button type="button" onClick={() => handleInspect(selectedDir)} disabled={inspecting || !selectedDir.trim()} className="btn-primary shrink-0 text-xs">
            <FolderSearch className="h-3.5 w-3.5" />
            <span>{inspecting ? 'Inspecting…' : 'Inspect Folder'}</span>
          </button>
        </div>

        {inspectError && (
          <AlertBanner tone="err" className="mt-4" title="Inspection Error">
            {inspectError}
          </AlertBanner>
        )}

        {inspectResult && (
          <div className="mt-4 space-y-3">
            <AlertBanner tone={inspectResult.backups?.length ? 'ok' : 'info'}>
              {inspectResult.message} (Path: <span className="font-mono">{inspectResult.directory}</span>)
            </AlertBanner>

            {inspectResult.backups?.length > 0 && (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {inspectResult.backups.map((b, idx) => (
                  <div key={idx} className="rounded-xl border border-borderSubtle bg-inset p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white">{b.modelName}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                          {b.productType || 'Unknown ID'} · Folder {b.folderIdRedacted}
                        </div>
                      </div>
                      <StatusBadge
                        tone={b.healthStatus === 'healthy' ? 'ok' : b.healthStatus === 'incomplete' ? 'warn' : 'err'}
                      >
                        {b.healthStatus.toUpperCase()}
                      </StatusBadge>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="text-slate-500">iOS / Build:</span>{' '}
                        <span className="font-mono text-slate-200">
                          {b.iosVersion || '—'}{b.buildVersion ? ` (${b.buildVersion})` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Encrypted:</span>{' '}
                        <span className={b.isEncrypted === true ? 'text-emerald-300' : b.isEncrypted === false ? 'text-amber-300' : 'text-slate-400'}>
                          {b.isEncrypted === true ? 'Yes' : b.isEncrypted === false ? 'No (Unencrypted)' : 'Unknown'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Snapshot:</span>{' '}
                        <span className="font-mono text-slate-200">{b.snapshotState || 'Unknown'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Size:</span>{' '}
                        <span className="font-mono text-slate-200">
                          {formatBytes(b.sizeBytes)}{b.sizeTruncated ? '+' : ''}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-500">Last Backup Date:</span>{' '}
                        <span className="font-mono text-slate-200">{b.lastBackupDate ? formatTimestamp(b.lastBackupDate) : 'Unavailable'}</span>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-borderSubtle pt-2.5">
                      {[
                        ['Info.plist', b.checks.hasInfoPlist],
                        ['Manifest.plist', b.checks.hasManifestPlist],
                        ['Status.plist', b.checks.hasStatusPlist],
                        ['Manifest.db', b.checks.hasManifestDb],
                        ['Finished', b.checks.isComplete],
                      ].map(([label, ok]) => (
                        <span key={label} className="inline-flex items-center gap-1 rounded border border-borderSubtle bg-card px-2 py-0.5 text-[10px] text-slate-300">
                          {ok ? <CheckCircle2 className="h-3 w-3 text-emerald-400" /> : <XCircle className="h-3 w-3 text-rose-400" />}
                          {label}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Recovery Mode & DFU Mode interactive guide */}
      <Card
        title="Recovery Mode & DFU Mode Guidance"
        subtitle="Button sequences vary by hardware family — select your iPhone generation below"
        icon={LifeBuoy}
        actions={
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(RECOVERY_GUIDES).map(([key, g]) => (
              <button
                key={key}
                type="button"
                onClick={() => setGuideLayout(key)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  guideLayout === key
                    ? 'border-sky-400/40 bg-accent-muted text-sky-200'
                    : 'border-borderSubtle bg-inset text-slate-400 hover:text-slate-200'
                }`}
              >
                {key === 'faceid-modern' ? 'iPhone 8–18' : key === 'home-haptic' ? 'iPhone 7/7+' : 'iPhone 6s / SE1'}
              </button>
            ))}
          </div>
        }
      >
        <div className="mb-4 text-xs text-slate-400">
          Selected layout: <strong className="text-slate-200">{activeGuide.label}</strong>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-amber-500/25 bg-inset p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-amber-300">Recovery Mode (iBoot)</h3>
              <StatusBadge tone="warn">PID 0x1281</StatusBadge>
            </div>
            <p className="mb-3 text-[11px] text-slate-400">
              Loads iBoot so Apple Devices / iTunes can update or restore iOS. Screen shows a cable icon pointing to a PC.
            </p>
            <ol className="space-y-2 text-xs leading-relaxed text-slate-300">
              {activeGuide.recoverySteps.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/15 font-mono text-[10px] font-bold text-amber-300">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl border border-rose-500/25 bg-inset p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-rose-300">DFU Mode (SecureROM)</h3>
              <StatusBadge tone="err">PID 0x1227</StatusBadge>
            </div>
            <p className="mb-3 text-[11px] text-slate-400">
              Device Firmware Upgrade bypasses iBoot/iOS entirely. Required for checkm8/palera1n and deep firmware restores. Display stays BLACK.
            </p>
            <ol className="space-y-2 text-xs leading-relaxed text-slate-300">
              {activeGuide.dfuSteps.map((step, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500/15 font-mono text-[10px] font-bold text-rose-300">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <div className="mt-3 rounded-lg border border-borderSubtle bg-card px-3 py-2 text-[11px] text-slate-400">
              <strong className="text-slate-200">How to Exit DFU:</strong> {activeGuide.exitDfu}
            </div>
          </div>
        </div>
      </Card>

      {/* Troubleshooting Accordion */}
      <Card title="Common Troubleshooting Guide" subtitle="Verified resolutions for Windows USB, backups, Recovery/DFU, and jailbreak prep" icon={HelpCircle}>
        <div className="divide-y divide-borderSubtle">
          {TROUBLESHOOTING_ITEMS.map((item, idx) => {
            const open = openFaqIdx === idx;
            return (
              <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(open ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-3 text-left text-xs font-medium text-slate-100 hover:text-sky-300"
                >
                  <span>{item.q}</span>
                  {open ? <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />}
                </button>
                {open && <p className="mt-2 pl-0.5 text-xs leading-relaxed text-slate-400">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Destructive Restore Warning Modal */}
      <Modal
        open={restoreModalOpen}
        tone="err"
        title="Warning: Device Restore May Erase All Data"
        onClose={() => {
          setRestoreModalOpen(false);
          setRestoreAcknowledged(false);
        }}
        footer={
          <button
            type="button"
            onClick={() => {
              setRestoreModalOpen(false);
              setRestoreAcknowledged(false);
            }}
            className="btn-secondary text-xs"
          >
            Close
          </button>
        }
      >
        {!restoreAcknowledged ? (
          <div className="space-y-3 text-xs leading-relaxed">
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>
                Restoring an iPhone via Apple Devices or iTunes <strong>permanently erases all user data</strong> and
                typically updates iOS to the latest Apple-signed release (which may remove jailbreak compatibility).
              </span>
            </div>
            <p className="text-slate-300">
              Confirm you have verified an encrypted backup and own/are authorized to restore this device (you will need the original Apple Account password if Find My is enabled).
            </p>
            <button
              type="button"
              onClick={() => setRestoreAcknowledged(true)}
              className="btn-danger w-full text-xs"
            >
              I Understand — Show Restore Instructions
            </button>
          </div>
        ) : (
          <ol className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <li>1. Confirm your local encrypted backup appears as <strong>HEALTHY</strong> in the Backup Inspector above.</li>
            <li>2. Open <strong>Apple Devices</strong> (Windows 11) or <strong>iTunes</strong> (Windows 10/11).</li>
            <li>3. Connect your iPhone (use Recovery Mode if the device will not boot normally).</li>
            <li>4. Click <strong>Restore iPhone</strong> — never interrupt power or unplug the USB cable during the restore bar.</li>
            <li>5. After the Hello screen appears, sign in with your own Apple Account (if Activation Lock prompts) and select <strong>Restore from Mac or PC Backup</strong>.</li>
            <li>6. Remember: restoring a backup from a <em>newer</em> iOS version onto an <em>older</em> iOS version is blocked by Apple.</li>
          </ol>
        )}
      </Modal>

      {/* Reset Checklist Modal */}
      <Modal
        open={resetChecklistModalOpen}
        tone="warn"
        title="Reset Backup Preparation Checklist?"
        onClose={() => setResetChecklistModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setResetChecklistModalOpen(false)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await onResetChecklist();
                setResetChecklistModalOpen(false);
              }}
              className="btn-danger text-xs"
            >
              Reset Checklist
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-300">
          This clears all checked items from the SQLite checklist table. It does <strong>not</strong> touch any backups on disk or any connected iPhone.
        </p>
      </Modal>
    </div>
  );
}
