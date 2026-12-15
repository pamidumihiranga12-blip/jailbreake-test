import React, { useState, useEffect, useMemo } from 'react';
import {
  Wrench,
  RefreshCw,
  ExternalLink,
  Download,
  FileCheck2,
  ShieldCheck,
  ShieldAlert,
  FolderOpen,
  ChevronDown,
  ChevronUp,
  History,
} from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { ProgressBar } from '../components/common/ProgressBar.jsx';
import { AlertBanner } from '../components/common/AlertBanner.jsx';
import { CopyButton } from '../components/common/CopyButton.jsx';
import { api } from '../utils/api.js';
import { formatBytes, formatTimestamp, truncateHash } from '../utils/formatters.js';

export function JailbreakToolsPage({ tools, verifiedFiles, onReloadTools, onOpenExternal, onNotify }) {
  const [filter, setFilter] = useState('all');
  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingToolId, setCheckingToolId] = useState(null);
  const [expandedId, setExpandedId] = useState('dopamine');

  // Official download state
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadProgress, setDownloadProgress] = useState(null);

  // Hash verifier state
  const [verifyFilePath, setVerifyFilePath] = useState('');
  const [selectedBrowserFile, setSelectedBrowserFile] = useState(null);
  const [verifyToolId, setVerifyToolId] = useState('dopamine');
  const [verifyAlgo, setVerifyAlgo] = useState('sha256');
  const [verifyExpected, setVerifyExpected] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const fileInputRef = React.useRef(null);

  useEffect(() => {
    const unsubscribe = api.tools.onDownloadProgress((p) => {
      setDownloadProgress(p);
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const filteredTools = useMemo(() => {
    if (filter === 'all') return tools;
    if (filter === 'legacy') return tools.filter((t) => t.status !== 'active');
    return tools.filter((t) => t.category === filter);
  }, [tools, filter]);

  const handleCheckAllUpdates = async () => {
    setCheckingAll(true);
    try {
      const res = await api.tools.checkUpdates();
      if (!res.ok) {
        onNotify('err', res.error || 'Update check failed.');
      } else {
        onNotify('info', `Checked ${res.checkedCount} upstream GitHub repos (${res.succeededCount} succeeded, ${res.failedCount} failed/offline).`);
        await onReloadTools();
      }
    } finally {
      setCheckingAll(false);
    }
  };

  const handleCheckOne = async (toolId) => {
    setCheckingToolId(toolId);
    try {
      const res = await api.tools.checkOneUpdate(toolId);
      if (!res.ok) {
        onNotify('warn', res.error || 'Upstream release check failed (offline or rate-limited).');
      } else if (res.status === 'update_available') {
        onNotify('warn', `Newer release v${res.remoteVersion} detected upstream (catalog has v${res.localVersion}).`);
      } else if (res.status === 'up_to_date') {
        onNotify('ok', `Up to date with official GitHub release v${res.remoteVersion}.`);
      } else {
        onNotify('info', res.message || `Status: ${res.status}`);
      }
      await onReloadTools();
    } finally {
      setCheckingToolId(null);
    }
  };

  const handleDownloadOfficial = async (tool) => {
    setDownloadingId(tool.id);
    setDownloadProgress({ toolId: tool.id, fileName: tool.primary_asset_name, receivedBytes: 0, totalBytes: tool.primary_asset_size || 0, percent: 0 });
    try {
      const res = await api.tools.downloadOfficial(tool.id);
      if (!res.ok) {
        onNotify('err', res.error || 'Official artifact download failed.');
      } else {
        const r = res.result;
        onNotify(
          r.matchStatus === 'verified_match' ? 'ok' : 'info',
          r.matchStatus === 'verified_match'
            ? `Downloaded & SHA-256 VERIFIED: ${r.fileName} (not executed).`
            : `Downloaded ${r.fileName} (no upstream SHA-256 published — verify manually).`
        );
        await onReloadTools();
      }
    } finally {
      setDownloadingId(null);
      setDownloadProgress(null);
    }
  };

  const handleBrowseFile = async () => {
    const res = await api.dialog.selectFile({ title: 'Select Downloaded Jailbreak File to Verify' });
    if (res.ok && !res.canceled && res.path) {
      setSelectedBrowserFile(null);
      setVerifyFilePath(res.path);
      return;
    }
    // In browser / Vercel mode, use native <input type="file"> + Web Crypto API (zero upload)
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    } else if (!res.ok && res.error) {
      onNotify('info', res.error);
    }
  };

  const handleBrowserFilePicked = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedBrowserFile(file);
    setVerifyFilePath(file.name);
    setVerifyError('');
    setVerifyResult(null);
  };

  const hashBrowserFile = async (file, algo) => {
    const webAlgo = algo === 'sha1' ? 'SHA-1' : 'SHA-256';
    const buf = await file.arrayBuffer();
    const digest = await window.crypto.subtle.digest(webAlgo, buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  };

  const handleVerifyHash = async (e) => {
    e.preventDefault();
    setVerifyError('');
    setVerifyResult(null);
    setVerifying(true);
    try {
      // Real client-side Web Crypto verification when user picked a browser File (zero upload)
      if (selectedBrowserFile && window.crypto?.subtle) {
        const algoKey = verifyAlgo === 'sha1' ? 'sha1' : 'sha256';
        const computed = await hashBrowserFile(selectedBrowserFile, algoKey);
        const tool = tools.find((t) => t.id === verifyToolId) || null;
        let expected = verifyExpected.trim().toLowerCase().replace(/^sha(256|1):/i, '');
        let hashSource = 'User-provided hash';
        if (!expected && tool) {
          expected = (algoKey === 'sha1' ? tool.primary_asset_sha1 : tool.primary_asset_sha256) || '';
          hashSource = tool.hash_source || `${tool.name} upstream record`;
        }
        const matchStatus = !expected ? 'no_reference' : computed === expected ? 'verified_match' : 'mismatch';
        const result = {
          fileName: selectedBrowserFile.name,
          fileSize: selectedBrowserFile.size,
          algorithm: algoKey.toUpperCase(),
          computedHash: computed,
          expectedHash: expected || null,
          matchStatus,
          hashSource: `${hashSource} (computed locally in browser via Web Crypto API — file not uploaded)`,
          verifiedAt: new Date().toISOString(),
          toolId: tool?.id || null,
        };
        setVerifyResult(result);
        api.tools.recordBrowserVerification?.(result);
        await onReloadTools();
        return;
      }

      const res = await api.tools.verifyLocalFile({
        filePath: verifyFilePath,
        toolId: verifyToolId,
        expectedHash: verifyExpected,
        algorithm: verifyAlgo,
      });
      if (!res.ok) {
        setVerifyError(res.error || 'Hash verification failed.');
      } else {
        setVerifyResult(res.result);
        await onReloadTools();
      }
    } catch (err) {
      setVerifyError(err?.message || 'Hash verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const selectedVerifyTool = tools.find((t) => t.id === verifyToolId) || null;

  return (
    <div className="space-y-6">
      {/* Local file SHA-256 / SHA-1 verifier */}
      <Card
        title="Trusted File Hash Verifier"
        subtitle="Compute genuine SHA-256 / SHA-1 digests locally using Node.js crypto and compare against official upstream hashes"
        icon={FileCheck2}
      >
        <form onSubmit={handleVerifyHash} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label htmlFor="verify-path" className="mb-1.5 block text-xs font-medium text-slate-300">
              Local File Path (.ipa, .tipa, .iso, .exe, .tar)
            </label>
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleBrowserFilePicked}
              />
              <input
                id="verify-path"
                type="text"
                value={verifyFilePath}
                onChange={(e) => {
                  setSelectedBrowserFile(null);
                  setVerifyFilePath(e.target.value);
                }}
                placeholder="C:\Users\...\Downloads\Dopamine.ipa (or click Browse)"
                className="panel-input font-mono text-xs"
                required
              />
              <button type="button" onClick={handleBrowseFile} className="btn-secondary shrink-0 px-3 text-xs">
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Browse</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="verify-tool" className="mb-1.5 block text-xs font-medium text-slate-300">
              Reference Tool
            </label>
            <select
              id="verify-tool"
              value={verifyToolId}
              onChange={(e) => {
                const tid = e.target.value;
                setVerifyToolId(tid);
                const t = tools.find((x) => x.id === tid);
                if (t?.primary_asset_sha256) setVerifyAlgo('sha256');
                else if (t?.primary_asset_sha1) setVerifyAlgo('sha1');
              }}
              className="panel-input text-xs"
            >
              <option value="">Custom / Manual Expected Hash</option>
              {tools.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} v{t.latest_version} {t.primary_asset_sha256 ? '(SHA-256)' : t.primary_asset_sha1 ? '(SHA-1)' : '(No digest)'}
                </option>
              ))}
            </select>
            {selectedVerifyTool && !verifyExpected && (
              <p className="mt-1 text-[11px] text-slate-500">
                {selectedVerifyTool.primary_asset_sha256 || selectedVerifyTool.primary_asset_sha1
                  ? `Official digest available (${selectedVerifyTool.hash_source}).`
                  : 'No upstream digest published — will compute digest for manual comparison.'}
              </p>
            )}
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="verify-algo" className="mb-1.5 block text-xs font-medium text-slate-300">
              Algorithm
            </label>
            <select
              id="verify-algo"
              value={verifyAlgo}
              onChange={(e) => setVerifyAlgo(e.target.value)}
              className="panel-input font-mono text-xs"
            >
              <option value="sha256">SHA-256</option>
              <option value="sha1">SHA-1</option>
            </select>
          </div>

          <div className="lg:col-span-2 lg:pt-[22px]">
            <button type="submit" disabled={verifying} className="btn-primary w-full py-2 text-xs">
              <ShieldCheck className="h-4 w-4" />
              <span>{verifying ? 'Hashing…' : 'Verify Hash'}</span>
            </button>
          </div>

          <div className="lg:col-span-12">
            <label htmlFor="verify-expected" className="mb-1 block text-[11px] font-medium text-slate-400">
              Override Expected Hash <span className="text-slate-500">(optional — leave blank to use verified upstream digest above)</span>
            </label>
            <input
              id="verify-expected"
              type="text"
              value={verifyExpected}
              onChange={(e) => setVerifyExpected(e.target.value)}
              placeholder="Paste trusted SHA-256 (64 hex chars) or SHA-1 (40 hex chars)"
              className="panel-input font-mono text-xs"
            />
          </div>
        </form>

        {verifyError && (
          <AlertBanner tone="err" className="mt-4" title="Verification Failed">
            {verifyError}
          </AlertBanner>
        )}

        {verifyResult && (
          <div className="mt-4">
            <AlertBanner
              tone={
                verifyResult.matchStatus === 'verified_match'
                  ? 'ok'
                  : verifyResult.matchStatus === 'mismatch'
                    ? 'err'
                    : 'info'
              }
              title={
                verifyResult.matchStatus === 'verified_match'
                  ? `Integrity Verified — ${verifyResult.algorithm} MATCHES official digest`
                  : verifyResult.matchStatus === 'mismatch'
                    ? `SECURITY WARNING — ${verifyResult.algorithm} MISMATCH! Do NOT use this file.`
                    : `${verifyResult.algorithm} Digest Computed (No Reference Hash)`
              }
            >
              <div className="mt-1 space-y-1.5 font-mono text-[11px]">
                <div>File: {verifyResult.fileName} ({formatBytes(verifyResult.fileSize)})</div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 break-all">Computed: {verifyResult.computedHash}</span>
                  <CopyButton text={verifyResult.computedHash} label="Copy" />
                </div>
                {verifyResult.expectedHash && <div className="break-all">Expected: {verifyResult.expectedHash}</div>}
                <div className="font-sans text-slate-400">Source: {verifyResult.hashSource}</div>
              </div>
            </AlertBanner>
          </div>
        )}
      </Card>

      {/* Catalog header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All (${tools.length})` },
            { id: 'jailbreak', label: 'Jailbreaks' },
            { id: 'helper', label: 'Windows & Signing Helpers' },
            { id: 'legacy', label: 'Legacy / Superseded' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                filter === tab.id
                  ? 'border-sky-400/40 bg-accent-muted text-sky-200'
                  : 'border-borderSubtle bg-card text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={handleCheckAllUpdates} disabled={checkingAll} className="btn-secondary text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${checkingAll ? 'animate-spin text-sky-400' : ''}`} />
          <span>{checkingAll ? 'Checking GitHub API…' : 'Check Official Releases'}</span>
        </button>
      </div>

      {/* Active download progress */}
      {downloadingId && downloadProgress && (
        <Card className="border-sky-500/35">
          <ProgressBar
            value={downloadProgress.percent || 0}
            indeterminate={!downloadProgress.totalBytes}
            label={`Downloading ${downloadProgress.fileName} (official GitHub release)`}
            sublabel={`${formatBytes(downloadProgress.receivedBytes)}${downloadProgress.totalBytes ? ` / ${formatBytes(downloadProgress.totalBytes)}` : ''}`}
          />
          <p className="mt-2 text-[11px] text-slate-400">
            Streaming directly over HTTPS from GitHub release CDN. SHA-256 will be verified automatically; files are never executed.
          </p>
        </Card>
      )}

      {/* Tool Cards */}
      <div className="space-y-4">
        {filteredTools.map((tool) => {
          const isExpanded = expandedId === tool.id;
          const statusTone =
            tool.status === 'active' ? 'ok' : tool.status === 'superseded' ? 'warn' : 'muted';
          const hasDigest = Boolean(tool.primary_asset_sha256 || tool.primary_asset_sha1);

          return (
            <Card key={tool.id} bodyClassName="p-0">
              <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-white">{tool.name}</h3>
                    <StatusBadge tone="info" className="font-mono">v{tool.latest_version}</StatusBadge>
                    <StatusBadge tone={statusTone}>{tool.status.toUpperCase()}</StatusBadge>
                    {hasDigest ? (
                      <StatusBadge tone="ok">
                        <ShieldCheck className="h-3 w-3" />
                        {tool.primary_asset_sha256 ? 'SHA-256 Published' : 'SHA-1 Published'}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="muted">
                        <ShieldAlert className="h-3 w-3" />
                        No Upstream Hash
                      </StatusBadge>
                    )}
                    {tool.remote_check_status === 'update_available' && (
                      <StatusBadge tone="warn">Upstream: v{tool.remote_latest_version}</StatusBadge>
                    )}
                    {tool.remote_check_status === 'up_to_date' && (
                      <StatusBadge tone="ok">Up to date</StatusBadge>
                    )}
                    {tool.remote_check_status === 'check_failed' && (
                      <StatusBadge tone="err">Check failed / offline</StatusBadge>
                    )}
                  </div>

                  <div className="mt-1 text-xs text-slate-400">
                    {tool.type} · by <span className="text-slate-300">{tool.developer}</span>
                    {tool.latest_release_date && ` · Released ${tool.latest_release_date}`}
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-300">{tool.description}</p>

                  <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-lg border border-borderSubtle bg-inset/70 px-3 py-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Supported SoCs</span>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-200">{tool.supported_soc_groups}</div>
                    </div>
                    <div className="rounded-lg border border-borderSubtle bg-inset/70 px-3 py-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Firmware Coverage</span>
                      <div className="mt-0.5 text-[11px] text-slate-200">{tool.supported_ios_summary}</div>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2 lg:w-56 lg:flex-col">
                  {tool.github_repo && (
                    <button
                      type="button"
                      onClick={() => handleCheckOne(tool.id)}
                      disabled={checkingToolId === tool.id || checkingAll}
                      className="btn-secondary w-full justify-start text-xs"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingToolId === tool.id ? 'animate-spin text-sky-400' : ''}`} />
                      <span>Check Release</span>
                    </button>
                  )}
                  {tool.primary_asset_url && (
                    <button
                      type="button"
                      onClick={() => handleDownloadOfficial(tool)}
                      disabled={Boolean(downloadingId)}
                      className="btn-primary w-full justify-start text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        Download ({tool.primary_asset_size ? formatBytes(tool.primary_asset_size) : 'Official'})
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenExternal(tool.docs_url)}
                    className="btn-ghost w-full justify-start border border-borderSubtle text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-sky-400" />
                    <span>Official Docs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : tool.id)}
                    className="btn-ghost w-full justify-between text-xs text-slate-300"
                  >
                    <span>{isExpanded ? 'Hide Details' : 'Steps & Hashes'}</span>
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="space-y-4 border-t border-borderSubtle bg-inset/45 px-5 py-4">
                  {/* Hash / artifact metadata */}
                  <div className="rounded-lg border border-borderSubtle bg-card p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200">
                        Primary Artifact: <span className="font-mono text-sky-400">{tool.primary_asset_name || 'External release page'}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenExternal(tool.release_url)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:underline"
                      >
                        Release Page <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                    {tool.primary_asset_sha256 && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-emerald-300">
                        <span>SHA-256: {tool.primary_asset_sha256}</span>
                        <CopyButton text={tool.primary_asset_sha256} label="Copy" />
                      </div>
                    )}
                    {tool.primary_asset_sha1 && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-emerald-300">
                        <span>SHA-1: {tool.primary_asset_sha1}</span>
                        <CopyButton text={tool.primary_asset_sha1} label="Copy" />
                      </div>
                    )}
                    <div className="mt-1.5 text-[11px] text-slate-400">
                      Digest note: {tool.hash_source} · Platform: {tool.supported_platforms} · Verified {tool.verified_at}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                        Installation & Preparation Instructions
                      </div>
                      <ol className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                        {(tool.install_steps || []).map((step, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="font-mono text-sky-400">{i + 1}.</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                        Known Limitations & Notes
                      </div>
                      <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
                        {(tool.limitations || []).map((lim, i) => (
                          <li key={i} className="flex gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                            <span>{lim}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Hash verification history */}
      <Card
        title="Verified File History"
        subtitle="Audit trail of every local hash check and official download recorded in SQLite"
        icon={History}
        bodyClassName="overflow-x-auto"
      >
        {verifiedFiles.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">No files have been hashed or downloaded yet.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-borderSubtle bg-inset/50 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Verified At</th>
                <th className="px-3 py-2.5">File</th>
                <th className="px-3 py-2.5">Algorithm</th>
                <th className="px-3 py-2.5">Digest</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borderSubtle">
              {verifiedFiles.map((f) => (
                <tr key={f.id} className="hover:bg-white/[0.02]">
                  <td className="whitespace-nowrap px-5 py-2 font-mono text-slate-400">{formatTimestamp(f.verified_at)}</td>
                  <td className="px-3 py-2 text-slate-200">{f.file_name} <span className="text-slate-500">({formatBytes(f.file_size)})</span></td>
                  <td className="px-3 py-2 font-mono text-slate-300">{f.algorithm}</td>
                  <td className="px-3 py-2 font-mono text-slate-400">{truncateHash(f.computed_hash, 12, 10)}</td>
                  <td className="px-5 py-2">
                    <StatusBadge
                      tone={f.match_status === 'verified_match' ? 'ok' : f.match_status === 'mismatch' ? 'err' : 'info'}
                    >
                      {f.match_status === 'verified_match'
                        ? 'MATCH'
                        : f.match_status === 'mismatch'
                          ? 'MISMATCH'
                          : 'COMPUTED'}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
