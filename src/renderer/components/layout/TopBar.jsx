import React from 'react';
import { RefreshCw, Shield, Terminal } from 'lucide-react';
import { NAV_ITEMS } from './Sidebar.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';

export function TopBar({ activePage, device, scanning, onScanDevice, appInfo, runtimeMode }) {
  const current = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];
  const isElectron = runtimeMode === 'electron';

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-borderSubtle bg-surface/90 px-6 backdrop-blur">
      <div className="flex min-w-0 items-center gap-3">
        <h1 className="truncate text-base font-semibold tracking-tight text-slate-100">
          {current.label}
        </h1>
        {appInfo?.lastCatalogVerification && (
          <StatusBadge tone="muted" className="hidden sm:inline-flex">
            Catalog verified {appInfo.lastCatalogVerification}
          </StatusBadge>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <StatusBadge
          tone={isElectron ? 'info' : 'warn'}
          className="hidden md:inline-flex"
        >
          <Terminal className="h-3 w-3" />
          {isElectron
            ? 'Electron Desktop IPC'
            : appInfo?.mode === 'vercel-serverless'
              ? 'Web Mode (No USB)'
              : 'Companion API Mode'}
        </StatusBadge>

        <StatusBadge
          tone={!device?.connected ? 'muted' : device.connectionMode === 'normal' ? 'ok' : 'warn'}
          dot
        >
          {!device
            ? 'Idle'
            : device.connected
              ? device.connectionMode === 'dfu'
                ? 'DFU Mode'
                : device.connectionMode === 'recovery'
                  ? 'Recovery Mode'
                  : 'Connected'
              : 'Disconnected'}
        </StatusBadge>

        <button
          type="button"
          onClick={onScanDevice}
          disabled={scanning}
          className="btn-secondary px-3 py-1.5 text-xs"
          title="Probe USB PnP, Apple Mobile Device Service (usbmuxd), and libimobiledevice"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin text-sky-400' : ''}`} />
          <span>{scanning ? 'Scanning…' : 'Scan USB'}</span>
        </button>

        <div
          className="hidden h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 lg:flex"
          title="Security Policy Enforced: Authorized Devices Only"
        >
          <Shield className="h-4 w-4" />
        </div>
      </div>
    </header>
  );
}
