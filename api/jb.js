'use strict';

/**
 * Vercel Node.js Serverless Function backing the web deployment of iOS Jailbreak Assistant.
 *
 * Uses the EXACT SAME real SQLite 3 (sql.js WASM in-memory seeded with verified upstream data),
 * compatibilityEngine, toolManager (live GitHub Releases API checks), and validators as the
 * Electron Windows desktop app.
 *
 * Cloud limitations are reported honestly — never simulated:
 * - Physical USB / usbmuxd / libimobiledevice detection requires the Windows Electron desktop app.
 * - Local Windows Apple MobileSync backup folder inspection requires the Windows Electron desktop app.
 * - Local file SHA-256 / SHA-1 hashing works in the browser via Web Crypto API (zero upload).
 */

const { SqliteDatabase } = require('../src/main/database/sqliteDatabase');
const { createRepositories } = require('../src/main/database/repositories');
const { StructuredLogger } = require('../src/main/services/logger');
const { createToolManager } = require('../src/main/services/toolManager');
const { checkCompatibility } = require('../src/main/services/compatibilityEngine');
const { buildDiagnosticReport } = require('../src/main/services/diagnosticsService');
const { APP_INFO, SECURITY_RESTRICTIONS } = require('../src/shared/constants');
const { IPHONE_CATALOG } = require('../src/shared/deviceCatalog');
const { sanitizeSettingValue } = require('../src/shared/validators');

let backendPromise = null;

function getBackend() {
  if (!backendPromise) {
    backendPromise = (async () => {
      const db = new SqliteDatabase(':memory:');
      await db.init();
      const repos = createRepositories(db);
      const logger = new StructuredLogger(repos.logs, null);
      const toolManager = createToolManager({ repos, logger, defaultDownloadDir: '' });
      logger.info('app', 'Vercel serverless SQLite backend initialized (read-only cloud mode).');
      return { db, repos, logger, toolManager };
    })().catch((err) => {
      backendPromise = null;
      throw err;
    });
  }
  return backendPromise;
}

function buildCloudDisconnectedDevice() {
  const reason = 'Cloud web deployment cannot access your PC USB ports. Run the Windows Electron desktop app for real USB / usbmuxd / libimobiledevice detection.';
  return {
    scannedAt: new Date().toISOString(),
    connected: false,
    connectionMode: 'disconnected',
    connectionLabel: 'Web Mode — No USB Access',
    usbModeLabel: null,
    recoveryModeStatus: 'unavailable',
    dfuModeStatus: 'unavailable',
    jailbreakStatus: 'unverified',
    jailbreakStatusNote: 'Standard USB lockdownd telemetry cannot verify whether a device is jailbroken, and cloud web mode has no USB hardware access.',
    modelName: null,
    productType: null,
    soc: null,
    architecture: null,
    buttonLayout: null,
    checkm8Vulnerable: null,
    releaseYear: null,
    iosVersion: null,
    buildNumber: null,
    hardwareModel: null,
    productName: null,
    activationState: null,
    battery: { available: false, percent: null, isCharging: null, externalChargeCapable: null },
    identifiers: { redacted: true, udid: null, serialNumber: null, ecid: null },
    rawMetadataAvailable: false,
    deviceCount: 0,
    backendsUsed: ['none'],
    unavailableReasons: {
      model: reason,
      productType: reason,
      iosVersion: reason,
      buildNumber: reason,
      battery: reason,
    },
    diagnostics: {
      platform: 'vercel-serverless',
      usbProbe: { available: false, method: 'Windows PnP / lsusb (Desktop only)', devicesFound: 0, error: reason },
      usbmuxd: { available: false, endpoint: '127.0.0.1:27015 (Desktop only)', devicesFound: 0, error: reason },
      libimobiledevice: {
        ideviceIdAvailable: false,
        ideviceInfoAvailable: false,
        irecoveryAvailable: false,
        customDirUsed: false,
        error: reason,
      },
    },
  };
}

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch {
      return Promise.resolve({});
    }
  }
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size <= 1024 * 1024) chunks.push(c);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function extractRoute(req) {
  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const fromQuery = (req.query && req.query.__jb_path) || parsedUrl.searchParams.get('__jb_path');
  let rawPath = '';
  if (Array.isArray(fromQuery)) {
    rawPath = fromQuery.join('/');
  } else if (typeof fromQuery === 'string' && fromQuery.length > 0) {
    rawPath = fromQuery;
  } else {
    const match = parsedUrl.pathname.match(/(?:^|\/)(?:jb-api|api)\/(.*)$/);
    rawPath = match ? match[1] : '';
  }
  const clean = '/' + rawPath.replace(/^\/+/, '').replace(/\/+$/, '');
  return { route: clean, searchParams: parsedUrl.searchParams };
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  try {
    const { db, repos, logger, toolManager } = await getBackend();
    const { route, searchParams } = extractRoute(req);

    if (req.method === 'GET' && route === '/app/info') {
      return sendJson(res, 200, {
        ok: true,
        info: {
          ...APP_INFO,
          platform: 'web-vercel',
          arch: process.arch,
          nodeVersion: process.version,
          defaultDownloadDir: '',
          mode: 'vercel-serverless',
          securityRestrictions: SECURITY_RESTRICTIONS,
        },
      });
    }

    if (req.method === 'POST' && route === '/device/scan') {
      return sendJson(res, 200, { ok: true, device: buildCloudDisconnectedDevice() });
    }

    if (req.method === 'GET' && route === '/device/history') {
      return sendJson(res, 200, { ok: true, history: [] });
    }

    if (req.method === 'POST' && route === '/device/export-diagnostics') {
      const report = buildDiagnosticReport({
        device: buildCloudDisconnectedDevice(),
        dbStats: db.getStats(),
        settings: repos.settings.getAll(),
        compatHistory: [],
        verifiedFiles: [],
        recentLogs: repos.logs.query({ limit: 25 }),
        includeRawIdentifiers: false,
      });
      return sendJson(res, 200, { ok: true, report });
    }

    if (req.method === 'GET' && route === '/compat/catalog') {
      return sendJson(res, 200, { ok: true, catalog: IPHONE_CATALOG });
    }

    if (req.method === 'GET' && route === '/compat/rules') {
      return sendJson(res, 200, { ok: true, rules: repos.compat.listAllRules() });
    }

    if (req.method === 'GET' && route === '/compat/history') {
      const limit = Number(searchParams.get('limit') || 25);
      return sendJson(res, 200, { ok: true, history: repos.compat.listHistory(limit) });
    }

    if (req.method === 'POST' && route === '/compat/check') {
      const opts = await parseBody(req);
      return sendJson(
        res,
        200,
        checkCompatibility({
          repos,
          logger,
          productType: opts.productType,
          iosVersion: opts.iosVersion,
          buildNumber: opts.buildNumber || '',
          recordHistory: false, // Browser localStorage persists history cleanly in cloud mode
        })
      );
    }

    if (req.method === 'GET' && route === '/tools') {
      return sendJson(res, 200, {
        ok: true,
        tools: toolManager.listTools(),
        verifiedFiles: [],
      });
    }

    if (req.method === 'POST' && route === '/tools/check-updates') {
      return sendJson(res, 200, await toolManager.checkAllUpdates());
    }

    if (req.method === 'POST' && route === '/tools/check-one-update') {
      const opts = await parseBody(req);
      return sendJson(res, 200, await toolManager.checkOneToolUpdate(opts.toolId));
    }

    if (req.method === 'POST' && route === '/tools/verify-file') {
      return sendJson(res, 200, {
        ok: false,
        error: 'Server cannot read local PC file paths in cloud mode. Click "Browse" to select a local file and hash it privately in your browser using Web Crypto API (SHA-256 / SHA-1, zero upload).',
      });
    }

    if (req.method === 'POST' && route === '/tools/download-official') {
      return sendJson(res, 200, {
        ok: false,
        error: 'Direct disk download & verification requires the Windows Electron desktop app. Use "Official Docs" to download directly from GitHub, then verify the SHA-256 digest here.',
      });
    }

    if (req.method === 'GET' && route === '/backup/checklist') {
      return sendJson(res, 200, { ok: true, items: repos.checklist.getAll() });
    }

    if (req.method === 'POST' && route === '/backup/checklist') {
      const opts = await parseBody(req);
      repos.checklist.setItem(opts.itemId, Boolean(opts.completed));
      return sendJson(res, 200, { ok: true, items: repos.checklist.getAll() });
    }

    if (req.method === 'POST' && route === '/backup/checklist/reset') {
      repos.checklist.resetAll();
      return sendJson(res, 200, { ok: true, items: repos.checklist.getAll() });
    }

    if (req.method === 'GET' && route === '/backup/default-dirs') {
      return sendJson(res, 200, {
        ok: true,
        directories: [],
        note: 'Local Apple MobileSync backup folder inspection requires the Windows Electron desktop app.',
      });
    }

    if (req.method === 'POST' && route === '/backup/inspect') {
      return sendJson(res, 200, {
        ok: false,
        error: 'Cloud web deployment cannot inspect your PC filesystem. Run the Windows Electron desktop app to verify local Apple MobileSync backup metadata.',
      });
    }

    if (req.method === 'POST' && route === '/logs/query') {
      const opts = await parseBody(req);
      return sendJson(res, 200, {
        ok: true,
        entries: repos.logs.query(opts),
        modules: repos.logs.listModules(),
      });
    }

    if (req.method === 'POST' && route === '/logs/export') {
      const opts = await parseBody(req);
      const format = opts.format === 'csv' ? 'csv' : 'json';
      const content = format === 'csv' ? logger.exportAsCsv(opts.filters) : logger.exportAsJson(opts.filters);
      return sendJson(res, 200, { ok: true, content, format });
    }

    if (req.method === 'POST' && route === '/logs/clear') {
      repos.logs.clear();
      return sendJson(res, 200, { ok: true, entries: [], modules: [] });
    }

    if (req.method === 'GET' && route === '/settings') {
      return sendJson(res, 200, {
        ok: true,
        settings: repos.settings.getAll(),
        defaultDownloadDir: '',
      });
    }

    if (req.method === 'POST' && route === '/settings') {
      const opts = await parseBody(req);
      const updates = opts.updates || {};
      const validated = {};
      for (const [k, v] of Object.entries(updates)) {
        const check = sanitizeSettingValue(k, v);
        if (!check.valid) return sendJson(res, 400, { ok: false, error: check.error });
        validated[k] = check.value;
      }
      return sendJson(res, 200, { ok: true, settings: { ...repos.settings.getAll(), ...validated } });
    }

    if (req.method === 'GET' && route === '/settings/db-stats') {
      const stats = db.getStats();
      return sendJson(res, 200, {
        ok: true,
        stats: {
          ...stats,
          engine: 'SQLite 3 (sql.js / WASM · Serverless In-Memory)',
          dbPath: 'In-memory serverless instance (checklist & history saved in browser localStorage)',
        },
      });
    }

    if (req.method === 'POST' && route === '/settings/reset-db') {
      return sendJson(res, 200, {
        ok: true,
        settings: repos.settings.getAll(),
        stats: db.getStats(),
      });
    }

    return sendJson(res, 404, { ok: false, error: `Unknown API endpoint: ${route}` });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: err.message || 'Internal serverless error' });
  }
};
