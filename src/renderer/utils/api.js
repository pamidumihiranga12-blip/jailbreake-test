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

const WEB_STATE_KEY = 'jb-assistant-cloud-state-v1';
let isServerlessWeb = false;

function readWebState() {
  try {
    const raw = window.localStorage.getItem(WEB_STATE_KEY);
    return raw ? JSON.parse(raw) : { checklist: {}, compatHistory: [], verifiedFiles: [], settings: {} };
  } catch {
    return { checklist: {}, compatHistory: [], verifiedFiles: [], settings: {} };
  }
}

function writeWebState(next) {
  try {
    window.localStorage.setItem(WEB_STATE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export const runtimeMode = hasElectron ? 'electron' : 'companion-http';

export const api = {
  getAppInfo: async () => {
    if (hasElectron) return window.jbAssistant.getAppInfo();
    const res = await httpJson('/app/info');
    if (res.ok && res.info?.mode === 'vercel-serverless') {
      isServerlessWeb = true;
    }
    return res;
  },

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
    check: async (payload) => {
      if (hasElectron) return window.jbAssistant.compat.check(payload);
      const res = await httpJson('/compat/check', 'POST', payload);
      if (isServerlessWeb && res.ok && res.result) {
        const state = readWebState();
        state.compatHistory = [
          {
            id: `web-${Date.now()}`,
            checked_at: res.result.checkedAt || new Date().toISOString(),
            product_type: res.result.device?.productType || payload.productType,
            model_name: res.result.device?.name || payload.productType,
            ios_version: res.result.iosVersion,
            build_number: res.result.buildNumber || '',
            overall_status: res.result.overallStatus,
            matched_tools: (res.result.matchedMethods || []).map((m) => m.methodName),
          },
          ...(state.compatHistory || []),
        ].slice(0, 50);
        writeWebState(state);
      }
      return res;
    },
    listRules: () =>
      hasElectron ? window.jbAssistant.compat.listRules() : httpJson('/compat/rules'),
    history: async (limit = 25) => {
      if (hasElectron) return window.jbAssistant.compat.history(limit);
      if (isServerlessWeb) {
        const state = readWebState();
        return { ok: true, history: (state.compatHistory || []).slice(0, limit) };
      }
      return httpJson(`/compat/history?limit=${encodeURIComponent(limit)}`);
    },
    catalog: () =>
      hasElectron ? window.jbAssistant.compat.catalog() : httpJson('/compat/catalog'),
  },

  tools: {
    list: async () => {
      if (hasElectron) return window.jbAssistant.tools.list();
      const res = await httpJson('/tools');
      if (isServerlessWeb && res.ok) {
        const state = readWebState();
        return { ...res, verifiedFiles: state.verifiedFiles || [] };
      }
      return res;
    },
    checkUpdates: () =>
      hasElectron ? window.jbAssistant.tools.checkUpdates() : httpJson('/tools/check-updates', 'POST', {}),
    checkOneUpdate: (toolId) =>
      hasElectron ? window.jbAssistant.tools.checkOneUpdate(toolId) : httpJson('/tools/check-one-update', 'POST', { toolId }),
    verifyLocalFile: (payload) =>
      hasElectron ? window.jbAssistant.tools.verifyLocalFile(payload) : httpJson('/tools/verify-file', 'POST', payload),
    recordBrowserVerification: (result) => {
      if (!isServerlessWeb || !result) return;
      const state = readWebState();
      state.verifiedFiles = [
        {
          id: `web-hash-${Date.now()}`,
          verified_at: result.verifiedAt || new Date().toISOString(),
          file_name: result.fileName,
          file_size: result.fileSize,
          algorithm: result.algorithm,
          computed_hash: result.computedHash,
          expected_hash: result.expectedHash,
          match_status: result.matchStatus,
          hash_source: result.hashSource,
          tool_id: result.toolId || null,
        },
        ...(state.verifiedFiles || []),
      ].slice(0, 50);
      writeWebState(state);
    },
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
    getChecklist: async () => {
      if (hasElectron) return window.jbAssistant.backup.getChecklist();
      const res = await httpJson('/backup/checklist');
      if (isServerlessWeb && res.ok) {
        const saved = readWebState().checklist || {};
        return {
          ok: true,
          items: (res.items || []).map((item) => ({
            ...item,
            completed: Object.prototype.hasOwnProperty.call(saved, item.id) ? Boolean(saved[item.id]?.completed) : item.completed,
            updated_at: saved[item.id]?.updatedAt || item.updated_at,
          })),
        };
      }
      return res;
    },
    setChecklistItem: async (itemId, completed) => {
      if (hasElectron) return window.jbAssistant.backup.setChecklistItem(itemId, completed);
      if (isServerlessWeb) {
        const state = readWebState();
        state.checklist = {
          ...(state.checklist || {}),
          [itemId]: { completed: Boolean(completed), updatedAt: new Date().toISOString() },
        };
        writeWebState(state);
        return api.backup.getChecklist();
      }
      return httpJson('/backup/checklist', 'POST', { itemId, completed });
    },
    resetChecklist: async () => {
      if (hasElectron) return window.jbAssistant.backup.resetChecklist();
      if (isServerlessWeb) {
        const state = readWebState();
        state.checklist = {};
        writeWebState(state);
        return api.backup.getChecklist();
      }
      return httpJson('/backup/checklist/reset', 'POST', {});
    },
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
    get: async () => {
      if (hasElectron) return window.jbAssistant.settings.get();
      const res = await httpJson('/settings');
      if (isServerlessWeb && res.ok) {
        const saved = readWebState().settings || {};
        return { ...res, settings: { ...res.settings, ...saved } };
      }
      return res;
    },
    update: async (updates) => {
      if (hasElectron) return window.jbAssistant.settings.update(updates);
      const res = await httpJson('/settings', 'POST', { updates });
      if (isServerlessWeb && res.ok) {
        const state = readWebState();
        state.settings = { ...(state.settings || {}), ...updates };
        writeWebState(state);
        return { ok: true, settings: { ...res.settings, ...state.settings } };
      }
      return res;
    },
    getDbStats: () =>
      hasElectron ? window.jbAssistant.settings.getDbStats() : httpJson('/settings/db-stats'),
    resetDb: async () => {
      if (hasElectron) return window.jbAssistant.settings.resetDb();
      if (isServerlessWeb) {
        writeWebState({ checklist: {}, compatHistory: [], verifiedFiles: [], settings: {} });
      }
      return httpJson('/settings/reset-db', 'POST', {});
    },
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
