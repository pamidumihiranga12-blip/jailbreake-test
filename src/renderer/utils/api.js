/**
 * Unified API client connecting React renderer to:
 * 1) Electron secure contextBridge IPC (`window.jbAssistant`) — primary Windows desktop runtime.
 * 2) Local companion backend API (`/api/*` served by scripts/preview-server.js) when previewing
 *    the built UI in a browser. Uses the EXACT SAME real Node.js + SQLite backend services.
 *
 * NEVER returns simulated or placeholder device/compatibility data.
 */

const hasElectron = typeof window !== 'undefined' && Boolean(window.jbAssistant);

/**
 * Resolve API URL relative to the document base URI (matching Vite's `base: './'`)
 * so requests stay inside subpath-mounted reverse proxies and use `/jb-api/` to
 * avoid colliding with any host proxy that reserves root `/api/`.
 */
function resolveApiUrl(endpoint, prefix = 'jb-api') {
  const normalized = String(endpoint || '').replace(/^\/+/, '');
  const base = (typeof document !== 'undefined' && document.baseURI) || window.location.href;
  return new URL(`${prefix}/${normalized}`, base).toString();
}

async function fetchJsonAt(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const contentType = res.headers.get('content-type') || 'unknown';
  const text = await res.text();
  try {
    return { status: res.status, contentType, json: JSON.parse(text), bodySnippet: '' };
  } catch {
    return {
      status: res.status,
      contentType,
      json: null,
      bodySnippet: text.replace(/\s+/g, ' ').trim().slice(0, 120),
    };
  }
}

async function httpJson(endpoint, method = 'GET', body = undefined) {
  const pageUrl = typeof window !== 'undefined' ? window.location.href.split('#')[0] : 'unknown';
  let primaryUrl = '';
  let fallbackUrl = '';
  try {
    primaryUrl = resolveApiUrl(endpoint, 'jb-api');
    const primary = await fetchJsonAt(primaryUrl, method, body);
    if (primary.json !== null) return primary.json;

    // Fallback to document-relative `api/` in case an older preview server is running
    if (primary.status === 404) {
      fallbackUrl = resolveApiUrl(endpoint, 'api');
      const fallback = await fetchJsonAt(fallbackUrl, method, body);
      if (fallback.json !== null) return fallback.json;
      return {
        ok: false,
        error: `Backend API endpoint not found (HTTP ${primary.status}). Ensure you opened the live preview server on port 4177 (not a static file preview) or launch via Electron.`,
        diagnostics: {
          pageUrl,
          primary: `${primaryUrl} -> HTTP ${primary.status} (${primary.contentType})`,
          fallback: `${fallbackUrl} -> HTTP ${fallback.status} (${fallback.contentType})`,
        },
      };
    }

    return {
      ok: false,
      error: `Invalid server response (HTTP ${primary.status}).`,
      diagnostics: {
        pageUrl,
        primary: `${primaryUrl} -> HTTP ${primary.status} (${primary.contentType})`,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: 'Desktop backend unavailable. Launch this app via Electron (`npm run dev` / packaged Windows .exe) or `npm run preview:backend`.',
      diagnostics: {
        pageUrl,
        primary: primaryUrl || endpoint,
        reason: err?.message || 'Network error',
      },
    };
  }
}

export const runtimeMode = hasElectron ? 'electron' : 'companion-http';

export const api = {
  getAppInfo: () =>
    hasElectron ? window.jbAssistant.getAppInfo() : httpJson('/app/info'),

  device: {
    scan: (opts = {}) =>
      hasElectron ? window.jbAssistant.device.scan(opts) : httpJson('/device/scan', 'POST', opts),
    history: (limit = 20) =>
      hasElectron ? window.jbAssistant.device.history(limit) : httpJson(`/device/history?limit=${encodeURIComponent(limit)}`),
    exportDiagnostics: (opts = {}) =>
      hasElectron
        ? window.jbAssistant.device.exportDiagnostics(opts)
        : httpJson('/device/export-diagnostics', 'POST', opts),
  },

  compat: {
    check: (payload) =>
      hasElectron ? window.jbAssistant.compat.check(payload) : httpJson('/compat/check', 'POST', payload),
    listRules: () =>
      hasElectron ? window.jbAssistant.compat.listRules() : httpJson('/compat/rules'),
    history: (limit = 25) =>
      hasElectron ? window.jbAssistant.compat.history(limit) : httpJson(`/compat/history?limit=${encodeURIComponent(limit)}`),
    catalog: () =>
      hasElectron ? window.jbAssistant.compat.catalog() : httpJson('/compat/catalog'),
  },

  tools: {
    list: () =>
      hasElectron ? window.jbAssistant.tools.list() : httpJson('/tools'),
    checkUpdates: () =>
      hasElectron ? window.jbAssistant.tools.checkUpdates() : httpJson('/tools/check-updates', 'POST', {}),
    checkOneUpdate: (toolId) =>
      hasElectron ? window.jbAssistant.tools.checkOneUpdate(toolId) : httpJson('/tools/check-one-update', 'POST', { toolId }),
    verifyLocalFile: (payload) =>
      hasElectron ? window.jbAssistant.tools.verifyLocalFile(payload) : httpJson('/tools/verify-file', 'POST', payload),
    downloadOfficial: (toolId) =>
      hasElectron
        ? window.jbAssistant.tools.downloadOfficial(toolId)
        : httpJson('/tools/download-official', 'POST', { toolId }),
    openExternal: (url) =>
      hasElectron
        ? window.jbAssistant.tools.openExternal(url)
        : Promise.resolve().then(() => {
            window.open(url, '_blank', 'noopener,noreferrer');
            return { ok: true, opened: url };
          }),
    onDownloadProgress: (cb) =>
      hasElectron ? window.jbAssistant.tools.onDownloadProgress(cb) : () => {},
  },

  backup: {
    getChecklist: () =>
      hasElectron ? window.jbAssistant.backup.getChecklist() : httpJson('/backup/checklist'),
    setChecklistItem: (itemId, completed) =>
      hasElectron
        ? window.jbAssistant.backup.setChecklistItem(itemId, completed)
        : httpJson('/backup/checklist', 'POST', { itemId, completed }),
    resetChecklist: () =>
      hasElectron
        ? window.jbAssistant.backup.resetChecklist()
        : httpJson('/backup/checklist/reset', 'POST', {}),
    listDefaultDirs: () =>
      hasElectron ? window.jbAssistant.backup.listDefaultDirs() : httpJson('/backup/default-dirs'),
    inspectDir: (dirPath) =>
      hasElectron
        ? window.jbAssistant.backup.inspectDir(dirPath)
        : httpJson('/backup/inspect', 'POST', { dirPath }),
  },

  logs: {
    query: (filters = {}) =>
      hasElectron ? window.jbAssistant.logs.query(filters) : httpJson('/logs/query', 'POST', filters),
    export: (format, filters = {}) =>
      hasElectron
        ? window.jbAssistant.logs.export(format, filters)
        : httpJson('/logs/export', 'POST', { format, filters }),
    clear: () =>
      hasElectron ? window.jbAssistant.logs.clear() : httpJson('/logs/clear', 'POST', {}),
  },

  settings: {
    get: () =>
      hasElectron ? window.jbAssistant.settings.get() : httpJson('/settings'),
    update: (updates) =>
      hasElectron ? window.jbAssistant.settings.update(updates) : httpJson('/settings', 'POST', { updates }),
    getDbStats: () =>
      hasElectron ? window.jbAssistant.settings.getDbStats() : httpJson('/settings/db-stats'),
    resetDb: () =>
      hasElectron ? window.jbAssistant.settings.resetDb() : httpJson('/settings/reset-db', 'POST', {}),
  },

  dialog: {
    selectFile: (opts = {}) =>
      hasElectron
        ? window.jbAssistant.dialog.selectFile(opts)
        : Promise.resolve({ ok: false, error: 'Native file dialog requires Electron desktop mode. You can paste a local path directly below.' }),
    selectDir: (opts = {}) =>
      hasElectron
        ? window.jbAssistant.dialog.selectDir(opts)
        : Promise.resolve({ ok: false, error: 'Native folder dialog requires Electron desktop mode. You can paste a directory path directly below.' }),
  },
};
