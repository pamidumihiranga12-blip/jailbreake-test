import React, { useState, useEffect } from 'react';
import { ScrollText, RefreshCw, Download, Trash2, Search } from 'lucide-react';
import { Card } from '../components/common/Card.jsx';
import { StatusBadge } from '../components/common/StatusBadge.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { api } from '../utils/api.js';
import { formatTimestamp, downloadBlobText } from '../utils/formatters.js';

export function LogsPage({ onNotify }) {
  const [entries, setEntries] = useState([]);
  const [modules, setModules] = useState([]);
  const [level, setLevel] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await api.logs.query({ level, module: moduleFilter, search, limit: 300 });
      if (res.ok) {
        setEntries(res.entries || []);
        setModules(res.modules || []);
      } else {
        onNotify('err', res.error || 'Failed to query application logs.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [level, moduleFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadLogs();
  };

  const handleExport = async (format) => {
    const res = await api.logs.export(format, { level, module: moduleFilter, search, limit: 1000 });
    if (!res.ok) {
      onNotify('err', res.error || 'Failed to export logs.');
    } else if (res.content) {
      downloadBlobText(
        res.content,
        `ios-jb-assistant-logs-${new Date().toISOString().slice(0, 10)}.${format}`,
        format === 'csv' ? 'text/csv' : 'application/json'
      );
      onNotify('ok', `Exported logs as ${format.toUpperCase()}.`);
    } else if (!res.canceled) {
      onNotify('ok', `Exported logs to ${res.savedPath}`);
    }
  };

  const handleClear = async () => {
    const res = await api.logs.clear();
    setClearModalOpen(false);
    if (res.ok) {
      setEntries(res.entries || []);
      setModules(res.modules || []);
      onNotify('info', 'Application logs cleared.');
    } else {
      onNotify('err', res.error || 'Could not clear logs.');
    }
  };

  return (
    <div className="space-y-6">
      <Card
        title="Structured Application Logs"
        subtitle="SQLite + rotating JSONL file logs · Sensitive device identifiers & credentials automatically scrubbed"
        icon={ScrollText}
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handleExport('json')} className="btn-secondary text-xs">
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button type="button" onClick={() => handleExport('csv')} className="btn-secondary text-xs">
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button type="button" onClick={() => setClearModalOpen(true)} className="btn-danger text-xs">
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </div>
        }
      >
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-2">
            <select value={level} onChange={(e) => setLevel(e.target.value)} className="panel-input text-xs">
              <option value="all">All Levels</option>
              <option value="debug">DEBUG</option>
              <option value="info">INFO</option>
              <option value="warn">WARN</option>
              <option value="error">ERROR</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="panel-input text-xs">
              <option value="all">All Modules</option>
              {modules.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search message or context…"
              className="panel-input pl-8 text-xs"
            />
          </div>
          <div className="md:col-span-2">
            <button type="submit" disabled={loading} className="btn-primary w-full py-2 text-xs">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </form>
      </Card>

      <Card bodyClassName="overflow-x-auto max-h-[60vh] overflow-y-auto">
        {entries.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No log entries match the active filters.</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-borderSubtle bg-surface text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Level</th>
                <th className="px-3 py-2.5">Module</th>
                <th className="px-4 py-2.5">Message & Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borderSubtle">
              {entries.map((e) => {
                const tone =
                  e.level === 'error' ? 'err' : e.level === 'warn' ? 'warn' : e.level === 'debug' ? 'muted' : 'info';
                return (
                  <tr key={e.id} className="align-top hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums text-slate-400">
                      {formatTimestamp(e.timestamp)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <StatusBadge tone={tone}>{e.level.toUpperCase()}</StatusBadge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-sky-300/90">{e.module}</td>
                    <td className="px-4 py-2.5">
                      <div className="text-slate-200">{e.message}</div>
                      {e.context && (
                        <pre className="mt-1 overflow-x-auto rounded border border-borderSubtle bg-inset px-2 py-1 font-mono text-[10px] text-slate-400">
                          {JSON.stringify(e.context)}
                        </pre>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Modal
        open={clearModalOpen}
        tone="warn"
        title="Clear Application Log History?"
        onClose={() => setClearModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setClearModalOpen(false)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="button" onClick={handleClear} className="btn-danger text-xs">
              Clear SQLite Logs
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed text-slate-300">
          This permanently deletes all log rows stored inside the SQLite database table. Export logs first if you need them for troubleshooting.
        </p>
      </Modal>
    </div>
  );
}
