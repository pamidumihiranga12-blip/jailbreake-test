import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ExternalLink, X, CheckCircle2, AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { Sidebar } from './components/layout/Sidebar.jsx';
import { TopBar } from './components/layout/TopBar.jsx';
import { Modal } from './components/common/Modal.jsx';
import { AlertBanner } from './components/common/AlertBanner.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ConnectedDevicePage } from './pages/ConnectedDevicePage.jsx';
import { CompatibilityPage } from './pages/CompatibilityPage.jsx';
import { JailbreakToolsPage } from './pages/JailbreakToolsPage.jsx';
import { BackupRecoveryPage } from './pages/BackupRecoveryPage.jsx';
import { DocumentationPage } from './pages/DocumentationPage.jsx';
import { LogsPage } from './pages/LogsPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { api, runtimeMode } from './utils/api.js';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [appInfo, setAppInfo] = useState(null);
  const [settings, setSettings] = useState(null);
  const [device, setDevice] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [tools, setTools] = useState([]);
  const [verifiedFiles, setVerifiedFiles] = useState([]);
  const [checklist, setChecklist] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);
  const [dbStats, setDbStats] = useState(null);
  const [backendError, setBackendError] = useState(null);
  const [retryingBackend, setRetryingBackend] = useState(false);
  const [compatPrefill, setCompatPrefill] = useState(null);

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  // External link confirmation modal
  const [pendingUrl, setPendingUrl] = useState(null);

  const notify = useCallback((tone, message) => {
    setToast({ tone, message, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  const reloadTools = useCallback(async () => {
    const res = await api.tools.list();
    if (res.ok) {
      setTools(res.tools || []);
      setVerifiedFiles(res.verifiedFiles || []);
    }
  }, []);

  const reloadLogs = useCallback(async () => {
    const res = await api.logs.query({ limit: 15 });
    if (res.ok) setRecentLogs(res.entries || []);
  }, []);

  const reloadDbStats = useCallback(async () => {
    const res = await api.settings.getDbStats();
    if (res.ok) setDbStats(res.stats);
  }, []);

  const scanDevice = useCallback(async (opts = { manual: true }) => {
    setScanning(true);
    try {
      const res = await api.device.scan(opts);
      if (res.ok && res.device) {
        setDevice(res.device);
        if (opts.manual) {
          if (res.device.connected) {
            notify('ok', `Detected ${res.device.modelName || 'Apple device'} (${res.device.connectionLabel}).`);
          } else {
            notify('info', 'USB scan complete — no iPhone connected.');
          }
        }
        await reloadLogs();
      } else {
        notify('err', res.error || 'Device scan failed.');
      }
    } finally {
      setScanning(false);
    }
  }, [notify, reloadLogs]);

  const hydrateFromBackend = useCallback(async (isMountedCheck = () => true) => {
    const infoRes = await api.getAppInfo();
    if (!isMountedCheck()) return;
    if (!infoRes.ok) {
      setBackendError({
        message: infoRes.error || 'Could not reach desktop backend.',
        diagnostics: infoRes.diagnostics || null,
      });
      return;
    }
    setBackendError(null);
    setAppInfo(infoRes.info);

    const [setRes, toolsRes, chkRes, logsRes, statsRes] = await Promise.all([
      api.settings.get(),
      api.tools.list(),
      api.backup.getChecklist(),
      api.logs.query({ limit: 15 }),
      api.settings.getDbStats(),
    ]);
    if (!isMountedCheck()) return;
    if (setRes.ok) setSettings(setRes.settings);
    if (toolsRes.ok) {
      setTools(toolsRes.tools || []);
      setVerifiedFiles(toolsRes.verifiedFiles || []);
    }
    if (chkRes.ok) setChecklist(chkRes.items || []);
    if (logsRes.ok) setRecentLogs(logsRes.entries || []);
    if (statsRes.ok) setDbStats(statsRes.stats);

    // Run one genuine non-intrusive initial USB probe silently
    const scanRes = await api.device.scan({ manual: false });
    if (isMountedCheck() && scanRes.ok) setDevice(scanRes.device);
  }, []);

  // Initial load from real SQLite backend
  useEffect(() => {
    let mounted = true;
    hydrateFromBackend(() => mounted);
    return () => {
      mounted = false;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [hydrateFromBackend]);

  const handleRetryBackend = async () => {
    setRetryingBackend(true);
    try {
      await hydrateFromBackend();
    } finally {
      setRetryingBackend(false);
    }
  };

  // Optional auto-refresh timer from Settings
  useEffect(() => {
    if (!settings?.autoRefreshEnabled) return undefined;
    const ms = Math.max(5, Math.min(300, Number(settings.autoRefreshIntervalSec) || 15)) * 1000;
    const id = setInterval(() => {
      scanDevice({ manual: false });
    }, ms);
    return () => clearInterval(id);
  }, [settings?.autoRefreshEnabled, settings?.autoRefreshIntervalSec, scanDevice]);

  // Refresh dashboard metrics when navigating back to dashboard
  useEffect(() => {
    if (activePage === 'dashboard') {
      reloadLogs();
      reloadDbStats();
    }
  }, [activePage, reloadLogs, reloadDbStats]);

  const handleOpenExternal = useCallback(async (url) => {
    if (!url) return;
    if (settings?.confirmBeforeExternalLinks !== false) {
      setPendingUrl(url);
      return;
    }
    const res = await api.tools.openExternal(url);
    if (!res.ok) notify('err', res.error || 'Blocked external URL.');
  }, [settings, notify]);

  const confirmExternalOpen = async () => {
    const target = pendingUrl;
    setPendingUrl(null);
    if (!target) return;
    const res = await api.tools.openExternal(target);
    if (!res.ok) notify('err', res.error || 'Blocked external URL.');
  };

  const handleCheckConnected = (dev) => {
    setCompatPrefill({
      productType: dev.productType,
      iosVersion: dev.iosVersion,
      buildNumber: dev.buildNumber || '',
    });
    setActivePage('compatibility');
  };

  const handleToggleChecklist = async (itemId, completed) => {
    const res = await api.backup.setChecklistItem(itemId, completed);
    if (res.ok) setChecklist(res.items || []);
    else notify('err', res.error || 'Failed to update checklist.');
  };

  const handleResetChecklist = async () => {
    const res = await api.backup.resetChecklist();
    if (res.ok) {
      setChecklist(res.items || []);
      notify('info', 'Backup checklist reset.');
    }
  };

  const toastTone = toast?.tone || 'info';
  const ToastIcon =
    toastTone === 'ok'
      ? CheckCircle2
      : toastTone === 'err'
        ? AlertCircle
        : toastTone === 'warn'
          ? AlertTriangle
          : Info;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas text-slate-100">
      <Sidebar activePage={activePage} onNavigate={setActivePage} device={device} appInfo={appInfo} />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          activePage={activePage}
          device={device}
          scanning={scanning}
          onScanDevice={() => scanDevice({ manual: true })}
          appInfo={appInfo}
          runtimeMode={runtimeMode}
        />

        <main className="flex-1 overflow-y-auto px-6 py-6">
          <div className="mx-auto max-w-7xl space-y-5">
            {backendError && (
              <AlertBanner tone="err" title="Backend Connection Error">
                <div className="space-y-2">
                  <p>{backendError.message}</p>
                  {backendError.diagnostics && (
                    <div className="rounded-lg border border-rose-500/25 bg-black/25 px-3 py-2 font-mono text-[11px] leading-relaxed text-rose-200/90 break-all">
                      <div>Page: {backendError.diagnostics.pageUrl}</div>
                      {backendError.diagnostics.primary && <div>Primary: {backendError.diagnostics.primary}</div>}
                      {backendError.diagnostics.fallback && <div>Fallback: {backendError.diagnostics.fallback}</div>}
                      {backendError.diagnostics.reason && <div>Detail: {backendError.diagnostics.reason}</div>}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleRetryBackend}
                    disabled={retryingBackend}
                    className="btn-secondary text-xs"
                  >
                    {retryingBackend ? 'Retrying…' : 'Retry Connection'}
                  </button>
                </div>
              </AlertBanner>
            )}

            {activePage === 'dashboard' && (
              <DashboardPage
                device={device}
                scanning={scanning}
                onScanDevice={() => scanDevice({ manual: true })}
                tools={tools}
                checklist={checklist}
                recentLogs={recentLogs}
                dbStats={dbStats}
                onNavigate={setActivePage}
              />
            )}

            {activePage === 'device' && (
              <ConnectedDevicePage
                device={device}
                scanning={scanning}
                onScanDevice={scanDevice}
                onCheckConnected={handleCheckConnected}
                onNotify={notify}
              />
            )}

            {activePage === 'compatibility' && (
              <CompatibilityPage
                device={device}
                prefill={compatPrefill}
                onClearPrefill={() => setCompatPrefill(null)}
                onOpenExternal={handleOpenExternal}
                onNotify={notify}
              />
            )}

            {activePage === 'tools' && (
              <JailbreakToolsPage
                tools={tools}
                verifiedFiles={verifiedFiles}
                onReloadTools={reloadTools}
                onOpenExternal={handleOpenExternal}
                onNotify={notify}
              />
            )}

            {activePage === 'backup' && (
              <BackupRecoveryPage
                device={device}
                checklist={checklist}
                onToggleChecklist={handleToggleChecklist}
                onResetChecklist={handleResetChecklist}
                onNotify={notify}
              />
            )}

            {activePage === 'docs' && (
              <DocumentationPage onOpenExternal={handleOpenExternal} />
            )}

            {activePage === 'logs' && <LogsPage onNotify={notify} />}

            {activePage === 'settings' && (
              <SettingsPage
                onSettingsChanged={(next) => {
                  setSettings(next);
                  reloadDbStats();
                }}
                onNotify={notify}
              />
            )}
          </div>
        </main>
      </div>

      {/* Floating toast notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur ${
            toastTone === 'ok'
              ? 'border-emerald-500/40 bg-[#0D1E1A]/95 text-emerald-200'
              : toastTone === 'err'
                ? 'border-rose-500/40 bg-[#231016]/95 text-rose-200'
                : toastTone === 'warn'
                  ? 'border-amber-500/40 bg-[#22190B]/95 text-amber-200'
                  : 'border-sky-500/40 bg-[#0E1B28]/95 text-sky-200'
          }`}
          role="status"
        >
          <ToastIcon className="h-4 w-4 shrink-0" />
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Allowlisted external link confirmation modal */}
      <Modal
        open={Boolean(pendingUrl)}
        tone="info"
        title="Open Official External Documentation?"
        onClose={() => setPendingUrl(null)}
        footer={
          <>
            <button type="button" onClick={() => setPendingUrl(null)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="button" onClick={confirmExternalOpen} className="btn-primary text-xs">
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open in Browser</span>
            </button>
          </>
        }
      >
        <div className="space-y-2.5 text-xs leading-relaxed">
          <p className="text-slate-300">
            This URL has been verified against the application&apos;s HTTPS upstream domain allowlist:
          </p>
          <div className="break-all rounded-lg border border-borderSubtle bg-inset px-3 py-2 font-mono text-[11px] text-sky-300">
            {pendingUrl}
          </div>
          <p className="text-[11px] text-slate-400">
            Always verify downloads with SHA-256 checksums before trusting any file. You can disable this prompt in Settings.
          </p>
        </div>
      </Modal>
    </div>
  );
}
