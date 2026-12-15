import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  Search,
  ExternalLink,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  History,
  BookOpen,
} from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { AlertBanner } from '../components/common/AlertBanner.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { api } from '../utils/api.js';
import { formatTimestamp, truncateHash } from '../utils/formatters.js';

export function CompatibilityPage({ device, prefill, onClearPrefill, onOpenExternal, onNotify }) {
  const [catalog, setCatalog] = useState([]);
  const [rules, setRules] = useState([]);
  const [history, setHistory] = useState([]);

  const [productType, setProductType] = useState('');
  const [iosVersion, setIosVersion] = useState('');
  const [buildNumber, setBuildNumber] = useState('');

  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [matrixFilter, setMatrixFilter] = useState('');

  const loadInitial = async () => {
    const [catRes, rulesRes, histRes] = await Promise.all([
      api.compat.catalog(),
      api.compat.listRules(),
      api.compat.history(20),
    ]);
    if (catRes.ok) {
      setCatalog(catRes.catalog || []);
      if (!productType && !prefill && catRes.catalog?.length) {
        setProductType('iPhone12,1');
      }
    }
    if (rulesRes.ok) setRules(rulesRes.rules || []);
    if (histRes.ok) setHistory(histRes.history || []);
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (prefill) {
      if (prefill.productType) setProductType(prefill.productType);
      if (prefill.iosVersion) setIosVersion(prefill.iosVersion);
      if (prefill.buildNumber) setBuildNumber(prefill.buildNumber);
      if (prefill.productType && prefill.iosVersion) {
        runCheck(prefill.productType, prefill.iosVersion, prefill.buildNumber || '');
      }
      if (onClearPrefill) onClearPrefill();
    }
  }, [prefill]);

  const runCheck = async (pt, ver, bld) => {
    setError('');
    setChecking(true);
    try {
      const res = await api.compat.check({ productType: pt, iosVersion: ver, buildNumber: bld });
      if (!res.ok) {
        setError(res.error || 'Compatibility check failed.');
        setResult(null);
        return;
      }
      setResult(res.result);
      const histRes = await api.compat.history(20);
      if (histRes.ok) setHistory(histRes.history || []);
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runCheck(productType, iosVersion, buildNumber);
  };

  const handleUseConnected = () => {
    if (!device?.productType || !device?.iosVersion) {
      onNotify('warn', 'Connected device does not expose ProductType and iOS version yet. Enter them manually or install libimobiledevice.');
      return;
    }
    setProductType(device.productType);
    setIosVersion(device.iosVersion);
    setBuildNumber(device.buildNumber || '');
    runCheck(device.productType, device.iosVersion, device.buildNumber || '');
  };

  const selectedDeviceMeta = useMemo(
    () => catalog.find((d) => d.id === productType) || null,
    [catalog, productType]
  );

  const filteredRules = useMemo(() => {
    const q = matrixFilter.trim().toLowerCase();
    if (!q) return rules;
    return rules.filter(
      (r) =>
        r.soc_group.toLowerCase().includes(q) ||
        r.method_name.toLowerCase().includes(q) ||
        r.ios_min.includes(q) ||
        r.ios_max.includes(q) ||
        r.source_name.toLowerCase().includes(q)
    );
  }, [rules, matrixFilter]);

  const statusMeta = (status) => {
    switch (status) {
      case 'supported':
        return { tone: 'ok', label: 'Compatible', Icon: CheckCircle2, color: 'text-emerald-400' };
      case 'partial':
        return { tone: 'warn', label: 'Restricted Support', Icon: AlertTriangle, color: 'text-amber-400' };
      case 'unsupported':
        return { tone: 'err', label: 'Unsupported', Icon: XCircle, color: 'text-rose-400' };
      default:
        return { tone: 'muted', label: 'Unverified', Icon: HelpCircle, color: 'text-slate-400' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Query form */}
      <Card
        title="Verified Compatibility Checker"
        subtitle="Evaluated strictly against upstream-sourced SQLite rules (ios.cfw.guide & official GitHub repositories)"
        icon={ShieldCheck}
        actions={
          <button
            type="button"
            onClick={handleUseConnected}
            disabled={!device?.productType || !device?.iosVersion}
            className="btn-secondary text-xs"
            title="Populate form directly from the connected iPhone"
          >
            <Smartphone className="h-3.5 w-3.5 text-sky-400" />
            <span>Use Connected Device</span>
          </button>
        }
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="compat-model" className="mb-1.5 block text-xs font-medium text-slate-300">
              iPhone Model / Identifier
            </label>
            <select
              id="compat-model"
              value={productType}
              onChange={(e) => setProductType(e.target.value)}
              className="panel-input"
              required
            >
              <option value="">Select iPhone model…</option>
              {catalog.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.id}) — {d.soc}
                </option>
              ))}
            </select>
            {selectedDeviceMeta && (
              <p className="mt-1 text-[11px] text-slate-500">
                SoC: {selectedDeviceMeta.soc} ({selectedDeviceMeta.arch}) · Known iOS range: {selectedDeviceMeta.minIos}–{selectedDeviceMeta.maxIos} · checkm8: {selectedDeviceMeta.checkm8 ? 'Yes' : 'No'}
              </p>
            )}
          </div>

          <div className="md:col-span-3">
            <label htmlFor="compat-ios" className="mb-1.5 block text-xs font-medium text-slate-300">
              iOS Version
            </label>
            <input
              id="compat-ios"
              type="text"
              value={iosVersion}
              onChange={(e) => setIosVersion(e.target.value)}
              placeholder="e.g. 16.6.1 or 18.7.1"
              className="panel-input font-mono"
              required
            />
            <p className="mt-1 text-[11px] text-slate-500">Settings → General → About</p>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="compat-build" className="mb-1.5 block text-xs font-medium text-slate-300">
              Build # <span className="text-slate-500">(optional)</span>
            </label>
            <input
              id="compat-build"
              type="text"
              value={buildNumber}
              onChange={(e) => setBuildNumber(e.target.value)}
              placeholder="e.g. 20H18"
              className="panel-input font-mono uppercase"
            />
            <p className="mt-1 text-[11px] text-slate-500">Tap iOS Version in About</p>
          </div>

          <div className="md:col-span-2 md:pt-[22px]">
            <button type="submit" disabled={checking} className="btn-primary w-full py-2">
              <Search className="h-4 w-4" />
              <span>{checking ? 'Checking…' : 'Evaluate'}</span>
            </button>
          </div>
        </form>

        {error && (
          <AlertBanner tone="err" className="mt-4" title="Validation Error">
            {error}
          </AlertBanner>
        )}
      </Card>

      {/* Evaluation results */}
      {result ? (
        <div className="space-y-4">
          {(() => {
            const sm = statusMeta(result.overallStatus);
            const StatusIcon = sm.Icon;
            return (
              <Card
                className={
                  result.overallStatus === 'supported'
                    ? 'border-emerald-500/35'
                    : result.overallStatus === 'partial'
                      ? 'border-amber-500/35'
                      : result.overallStatus === 'unsupported'
                        ? 'border-rose-500/35'
                        : ''
                }
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="flex items-start gap-3">
                    <StatusIcon className={`mt-0.5 h-6 w-6 shrink-0 ${sm.color}`} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-white">{result.headline}</h3>
                        <StatusBadge tone={sm.tone}>{sm.label}</StatusBadge>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{result.explanation}</p>
                      <div className="mt-2.5 flex flex-wrap gap-2 font-mono text-[11px] text-slate-400">
                        <span>{result.device.modelName}</span>
                        <span>·</span>
                        <span>{result.device.productType}</span>
                        {result.device.soc && (
                          <>
                            <span>·</span>
                            <span>{result.device.soc} ({result.device.architecture})</span>
                          </>
                        )}
                        <span>·</span>
                        <span>iOS {result.input.iosVersion}{result.input.buildNumber ? ` (${result.input.buildNumber})` : ''}</span>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-[11px] text-slate-400">
                    <div>Catalog verified</div>
                    <div className="mt-0.5 font-mono text-slate-200">{result.catalogVerifiedAt}</div>
                  </div>
                </div>

                {result.advisories?.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {result.advisories.map((adv, idx) => (
                      <AlertBanner key={idx} tone={adv.level === 'warning' ? 'warn' : 'info'}>
                        {adv.message}
                      </AlertBanner>
                    ))}
                  </div>
                )}
              </Card>
            );
          })()}

          {/* Matched methods cards */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {result.matchedMethods.map((method) => {
              const sm = statusMeta(method.supportLevel);
              return (
                <Card
                  key={method.ruleId}
                  title={method.methodName}
                  subtitle={`Applies to iOS ${method.iosRange}${method.buildConstraint ? ` · Build ${method.buildConstraint}` : ''} · ${method.architectureNote || ''}`}
                  actions={
                    <div className="flex items-center gap-1.5">
                      {method.recommended && <StatusBadge tone="info">Recommended</StatusBadge>}
                      <StatusBadge tone={sm.tone}>{sm.label}</StatusBadge>
                    </div>
                  }
                >
                  <p className="text-xs leading-relaxed text-slate-300">{method.summary}</p>

                  {method.tool && (
                    <div className="mt-3 rounded-lg border border-borderSubtle bg-inset p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100">
                          {method.tool.name} <span className="font-mono text-sky-400">v{method.tool.latestVersion}</span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          Released {method.tool.latestReleaseDate || 'Unknown'}
                        </span>
                      </div>
                      {(method.tool.sha256 || method.tool.sha1) && (
                        <div className="mt-1 font-mono text-[11px] text-emerald-300/90">
                          {method.tool.sha256 ? `SHA-256: ${truncateHash(method.tool.sha256, 16, 12)}` : `SHA-1: ${method.tool.sha1}`}
                        </div>
                      )}
                    </div>
                  )}

                  {method.limitations?.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300/90">
                        Known Limitations & Warnings
                      </div>
                      <ul className="space-y-1 text-xs text-slate-300">
                        {method.limitations.map((lim, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-400" />
                            <span>{lim}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {method.prepSteps?.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300/90">
                        Required Preparation Steps
                      </div>
                      <ol className="space-y-1 text-xs text-slate-300">
                        {method.prepSteps.map((step, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="font-mono text-[11px] text-sky-400">{i + 1}.</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-borderSubtle pt-3 text-[11px]">
                    <div className="text-slate-400">
                      Source: <span className="text-slate-200">{method.sourceName}</span> · Verified{' '}
                      <span className="font-mono text-slate-200">{method.verifiedAt}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenExternal(method.sourceUrl)}
                      className="inline-flex items-center gap-1 font-medium text-sky-400 hover:text-sky-300"
                    >
                      <span>Open Source</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ) : (
        <EmptyState
          icon={ShieldCheck}
          title="Enter an iPhone model and iOS version to evaluate"
          description="Select your exact model and firmware version above (e.g., iPhone 11 / 18.7.1, iPhone 15 Pro / 17.3.1, iPhone X / 16.7, or iPhone 16 Pro / 26.0) to query verified upstream rules."
        />
      )}

      {/* Reference matrix browser */}
      <Card
        title="Full Verified Compatibility Matrix (SQLite)"
        subtitle={`${filteredRules.length} of ${rules.length} upstream-sourced rules shown`}
        icon={BookOpen}
        actions={
          <input
            type="text"
            value={matrixFilter}
            onChange={(e) => setMatrixFilter(e.target.value)}
            placeholder="Filter by SoC, tool, iOS…"
            className="panel-input w-56 py-1.5 text-xs"
          />
        }
        bodyClassName="max-h-96 overflow-auto"
      >
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-borderSubtle bg-surface text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-2.5">SoC Group</th>
              <th className="px-3 py-2.5">iOS Range</th>
              <th className="px-3 py-2.5">Build</th>
              <th className="px-3 py-2.5">Method</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-4 py-2.5">Source / Verified</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borderSubtle">
            {filteredRules.map((r) => {
              const sm = statusMeta(r.support_level);
              return (
                <tr key={r.id} className="hover:bg-white/[0.02]">
                  <td className="whitespace-nowrap px-4 py-2 font-mono font-semibold text-slate-200">{r.soc_group}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-300">
                    {r.ios_min === r.ios_max ? r.ios_min : `${r.ios_min}–${r.ios_max}`}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-400">{r.build_constraint || 'Any'}</td>
                  <td className="px-3 py-2 text-slate-200">{r.method_name}</td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <StatusBadge tone={sm.tone}>{sm.label}</StatusBadge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-slate-400">
                    <button
                      type="button"
                      onClick={() => onOpenExternal(r.source_url)}
                      className="text-sky-400 hover:underline"
                    >
                      {r.source_name}
                    </button>{' '}
                    <span className="font-mono text-[10px]">({r.verified_at})</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {/* Check history */}
      <Card
        title="Compatibility Check History"
        subtitle="Saved locally in SQLite for research traceability"
        icon={History}
        bodyClassName="overflow-x-auto"
      >
        {history.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">No checks recorded yet.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-borderSubtle bg-inset/50 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Checked At</th>
                <th className="px-3 py-2.5">Device</th>
                <th className="px-3 py-2.5">iOS / Build</th>
                <th className="px-3 py-2.5">Result</th>
                <th className="px-5 py-2.5">Matched Methods</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borderSubtle">
              {history.map((h) => {
                const sm = statusMeta(h.overall_status);
                return (
                  <tr key={h.id} className="hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-5 py-2 font-mono text-slate-400">{formatTimestamp(h.checked_at)}</td>
                    <td className="px-3 py-2 text-slate-200">{h.model_name} ({h.product_type})</td>
                    <td className="px-3 py-2 font-mono text-slate-300">{h.ios_version}{h.build_number ? ` (${h.build_number})` : ''}</td>
                    <td className="px-3 py-2"><StatusBadge tone={sm.tone}>{sm.label}</StatusBadge></td>
                    <td className="px-5 py-2 text-slate-300">
                      {h.matched_tools?.length ? h.matched_tools.join(', ') : 'None'}
                    </td>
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
