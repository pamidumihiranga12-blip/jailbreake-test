import React, { useState, useEffect } from 'react';
import { Settings, FolderOpen, Save, Database, RotateCcw, Shield } from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { AlertBanner } from '../components/common/AlertBanner.jsx';
import { api } from '../utils/api.js';
import { formatBytes } from '../utils/formatters.js';

export function SettingsPage({ onSettingsChanged, onNotify }) {
  const [form, setForm] = useState(null);
  const [defaultDownloadDir, setDefaultDownloadDir] = useState('');
  const [dbStats, setDbStats] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const load = async () => {
    const [sRes, dRes] = await Promise.all([api.settings.get(), api.settings.getDbStats()]);
    if (sRes.ok) {
      setForm(sRes.settings);
      setDefaultDownloadDir(sRes.defaultDownloadDir || '');
    }
    if (dRes.ok) setDbStats(dRes.stats);
  };

  useEffect(() => {
    load();
  }, []);

  const handleBrowse = async (field, title) => {
    const res = await api.dialog.selectDir({ title });
    if (res.ok && !res.canceled && res.path) {
      setForm((prev) => ({ ...prev, [field]: res.path }));
    } else if (!res.ok && res.error) {
      onNotify('info', res.error);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await api.settings.update({
        libimobiledevicePath: form.libimobiledevicePath || '',
        backupSearchPath: form.backupSearchPath || '',
        downloadDirectory: form.downloadDirectory || '',
        autoRefreshEnabled: Boolean(form.autoRefreshEnabled),
        autoRefreshIntervalSec: Number(form.autoRefreshIntervalSec) || 15,
        redactSensitiveByDefault: Boolean(form.redactSensitiveByDefault),
        requireHashCheckNotice: Boolean(form.requireHashCheckNotice),
        confirmBeforeExternalLinks: Boolean(form.confirmBeforeExternalLinks),
        logRetentionDays: Number(form.logRetentionDays) || 30,
      });
      if (!res.ok) {
        setError(res.error || 'Failed to save settings.');
      } else {
        setForm(res.settings);
        if (onSettingsChanged) onSettingsChanged(res.settings);
        onNotify('ok', 'Settings saved to SQLite database.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetDb = async () => {
    const res = await api.settings.resetDb();
    setResetModalOpen(false);
    if (res.ok) {
      setForm(res.settings);
      setDbStats(res.stats);
      if (onSettingsChanged) onSettingsChanged(res.settings);
      onNotify('info', 'User history, logs, checklist, and settings reset to defaults.');
    } else {
      onNotify('err', res.error || 'Reset failed.');
    }
  };

  if (!form) {
    return (
      <Card title="Settings" icon={Settings}>
        <div className="text-xs text-slate-400">Loading settings from SQLite…</div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card
        title="Application & Toolchain Settings"
        subtitle="Persisted inside local SQLite storage (%APPDATA%\iOS Jailbreak Assistant on Windows)"
        icon={Settings}
      >
        <form onSubmit={handleSave} className="space-y-5">
          {/* Paths */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="lg:col-span-2">
              <label htmlFor="set-lib" className="mb-1.5 block text-xs font-medium text-slate-300">
                libimobiledevice Binary Directory <span className="text-slate-500">(optional — leave blank to use system PATH)</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="set-lib"
                  type="text"
                  value={form.libimobiledevicePath || ''}
                  onChange={(e) => setForm({ ...form, libimobiledevicePath: e.target.value })}
                  placeholder="C:\Tools\libimobiledevice"
                  className="panel-input font-mono text-xs"
                />
                <button type="button" onClick={() => handleBrowse('libimobiledevicePath', 'Select libimobiledevice Folder')} className="btn-secondary shrink-0 text-xs">
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Browse</span>
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="set-backup" className="mb-1.5 block text-xs font-medium text-slate-300">
                Custom Apple Backup Folder <span className="text-slate-500">(optional)</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="set-backup"
                  type="text"
                  value={form.backupSearchPath || ''}
                  onChange={(e) => setForm({ ...form, backupSearchPath: e.target.value })}
                  placeholder="D:\iPhoneBackups\MobileSync\Backup"
                  className="panel-input font-mono text-xs"
                />
                <button type="button" onClick={() => handleBrowse('backupSearchPath', 'Select Custom Backup Folder')} className="btn-secondary shrink-0 text-xs">
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="set-dl" className="mb-1.5 block text-xs font-medium text-slate-300">
                Official Tool Download Folder
              </label>
              <div className="flex gap-2">
                <input
                  id="set-dl"
                  type="text"
                  value={form.downloadDirectory || ''}
                  onChange={(e) => setForm({ ...form, downloadDirectory: e.target.value })}
                  placeholder={defaultDownloadDir || 'Default Downloads folder'}
                  className="panel-input font-mono text-xs"
                />
                <button type="button" onClick={() => handleBrowse('downloadDirectory', 'Select Download Directory')} className="btn-secondary shrink-0 text-xs">
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[
              {
                key: 'redactSensitiveByDefault',
                title: 'Redact Sensitive Identifiers by Default',
                desc: 'Mask UDID, Serial Number, and ECID across UI views and exported diagnostics.',
              },
              {
                key: 'confirmBeforeExternalLinks',
                title: 'Confirm Before Opening External Links',
                desc: 'Display a domain-verification modal before opening allowlisted HTTPS sites.',
              },
              {
                key: 'autoRefreshEnabled',
                title: 'Periodic USB Device Polling',
                desc: 'Automatically re-run device detection on the configured interval below.',
              },
              {
                key: 'requireHashCheckNotice',
                title: 'Highlight Upstream Hash Notices',
                desc: 'Keep integrity guidance visible when tools do not publish upstream SHA-256 digests.',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-borderSubtle bg-inset/70 p-3.5 hover:border-borderStrong"
              >
                <input
                  type="checkbox"
                  checked={Boolean(form[item.key])}
                  onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-surface text-sky-500"
                />
                <div>
                  <div className="text-xs font-medium text-slate-100">{item.title}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{item.desc}</div>
                </div>
              </label>
            ))}
          </div>

          {/* Numeric controls */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="set-interval" className="mb-1.5 block text-xs font-medium text-slate-300">
                USB Auto-Refresh Interval (seconds, 5–300)
              </label>
              <input
                id="set-interval"
                type="number"
                min={5}
                max={300}
                value={form.autoRefreshIntervalSec ?? 15}
                onChange={(e) => setForm({ ...form, autoRefreshIntervalSec: e.target.value })}
                className="panel-input font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="set-retention" className="mb-1.5 block text-xs font-medium text-slate-300">
                Log Retention Period (days, 1–365)
              </label>
              <input
                id="set-retention"
                type="number"
                min={1}
                max={365}
                value={form.logRetentionDays ?? 30}
                onChange={(e) => setForm({ ...form, logRetentionDays: e.target.value })}
                className="panel-input font-mono text-xs"
              />
            </div>
          </div>

          {error && (
            <AlertBanner tone="err" title="Validation Error">
              {error}
            </AlertBanner>
          )}

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary text-xs">
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving…' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      </Card>

      {/* SQLite database overview */}
      <Card
        title="SQLite Database Storage"
        subtitle="Real relational database persisting catalog rules, logs, checks, checklist, and settings"
        icon={Database}
        actions={
          <button type="button" onClick={() => setResetModalOpen(true)} className="btn-danger text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset User Data</span>
          </button>
        }
      >
        {dbStats && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-lg border border-borderSubtle bg-inset p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Engine</div>
                <div className="mt-1 font-mono text-slate-200">{dbStats.engine}</div>
              </div>
              <div className="rounded-lg border border-borderSubtle bg-inset p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">File Size</div>
                <div className="mt-1 font-mono tabular-nums text-slate-200">{formatBytes(dbStats.fileSizeBytes)}</div>
              </div>
              <div className="rounded-lg border border-borderSubtle bg-inset p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Catalog Verified</div>
                <div className="mt-1 font-mono text-emerald-300">{dbStats.catalogVerifiedAt}</div>
              </div>
            </div>

            <div className="rounded-lg border border-borderSubtle bg-inset px-3 py-2 font-mono text-[11px] text-slate-400 break-all">
              {dbStats.dbPath}
            </div>

            <div className="flex flex-wrap gap-2">
              {Object.entries(dbStats.counts || {}).map(([table, count]) => (
                <StatusBadge key={table} tone="muted" className="font-mono">
                  {table}: {count}
                </StatusBadge>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card title="Security Compliance Statement" icon={Shield}>
        <p className="text-xs leading-relaxed text-slate-400">
          This desktop application strictly forbids passcode bypasses, iCloud Activation Lock bypasses, MDM bypasses,
          and unauthorized access to private user data. All operations are logged locally with sensitive identifiers scrubbed.
        </p>
      </Card>

      <Modal
        open={resetModalOpen}
        tone="err"
        title="Reset All Local User Data?"
        onClose={() => setResetModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setResetModalOpen(false)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="button" onClick={handleResetDb} className="btn-danger text-xs">
              Confirm Reset
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-300">
          This clears device detection history, compatibility check history, hash verification audit records, logs, checklist progress, and restores default settings. The verified upstream tool catalog and compatibility rules remain intact.
        </p>
      </Modal>
    </div>
  );
}
