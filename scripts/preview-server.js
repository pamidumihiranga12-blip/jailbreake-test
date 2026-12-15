'use strict';

/**
 * Local companion preview server serving the built React UI (`dist/`) AND real `/api/*`
 * routes backed by the EXACT SAME Node.js + SQLite services used by the Electron main process.
 *
 * NOTE: Desktop production builds use Electron's secure contextBridge IPC directly — no HTTP
 * port is opened in Electron mode. This script is provided for headless QA and web-previewing
 * the real UI + real SQLite backend on Linux/Windows without launching a native Electron window.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { bootstrapBackend } = require('../src/main/bootstrap');
const { APP_INFO, SECURITY_RESTRICTIONS } = require('../src/shared/constants');
const { IPHONE_CATALOG } = require('../src/shared/deviceCatalog');
const { sanitizeSettingValue } = require('../src/shared/validators');
const { detectConnectedDevice } = require('../src/main/services/deviceDetection');
const { checkCompatibility } = require('../src/main/services/compatibilityEngine');
const { inspectBackupDirectory, listDefaultBackupDirs } = require('../src/main/services/backupService');
const { buildDiagnosticReport } = require('../src/main/services/diagnosticsService');

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 4177);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        req.destroy(new Error('Request body too large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function start() {
  const backend = await bootstrapBackend();
  const { paths, db, repos, logger, toolManager } = backend;

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url, `http://${HOST}:${PORT}`);
    let pathname = parsedUrl.pathname;
    console.log(`[preview] ${req.method} ${req.url} (host=${req.headers.host || '-'})`);

    if (pathname.endsWith('/favicon.ico')) {
      res.writeHead(204);
      return res.end();
    }

    // Support both `/jb-api/*` (collision-safe behind host proxies) and `/api/*`
    // (including when mounted under a proxy subpath prefix).
    const apiMatch = pathname.match(/(?:^|\/)(?:jb-api|api)(\/.*)$/);
    if (apiMatch) {
      pathname = `/api${apiMatch[1]}`;
    }

    if (req.method === 'OPTIONS' && pathname.startsWith('/api/')) {
      res.writeHead(204);
      return res.end();
    }

    // API routes (identical real backend services as Electron IPC)
    if (pathname.startsWith('/api/')) {
      try {
        if (req.method === 'GET' && pathname === '/api/app/info') {
          return sendJson(res, 200, {
            ok: true,
            info: {
              ...APP_INFO,
              platform: process.platform,
              arch: process.arch,
              nodeVersion: process.version,
              defaultDownloadDir: paths.defaultDownloadDir,
              mode: 'companion-http',
              securityRestrictions: SECURITY_RESTRICTIONS,
            },
          });
        }

        if (req.method === 'POST' && pathname === '/api/device/scan') {
          const opts = await readBody(req);
          const settings = repos.settings.getAll();
          const redact = typeof opts.redactSensitive === 'boolean' ? opts.redactSensitive : Boolean(settings.redactSensitiveByDefault);
          const device = await detectConnectedDevice({
            libimobiledevicePath: settings.libimobiledevicePath || '',
            redactSensitive: redact,
          });
          if (device.connected) {
            repos.devices.recordDetection({
              detectedAt: device.scannedAt,
              modelName: device.modelName,
              productType: device.productType,
              soc: device.soc,
              iosVersion: device.iosVersion,
              buildNumber: device.buildNumber,
              connectionMode: device.connectionMode,
              backendUsed: device.backendsUsed.join(', '),
              batteryPercent: device.battery.percent,
              batteryCharging: device.battery.isCharging,
            });
          } else if (opts.manual) {
            logger.info('device', 'Manual USB scan completed: no iOS device detected.');
          }
          return sendJson(res, 200, { ok: true, device });
        }

        if (req.method === 'GET' && pathname === '/api/device/history') {
          const limit = Number(parsedUrl.searchParams.get('limit') || 20);
          return sendJson(res, 200, { ok: true, history: repos.devices.listHistory(limit) });
        }

        if (req.method === 'POST' && pathname === '/api/device/export-diagnostics') {
          const settings = repos.settings.getAll();
          const device = await detectConnectedDevice({
            libimobiledevicePath: settings.libimobiledevicePath || '',
            redactSensitive: true,
          });
          const report = buildDiagnosticReport({
            device,
            dbStats: db.getStats(),
            settings,
            compatHistory: repos.compat.listHistory(10),
            verifiedFiles: repos.verifiedFiles.listRecent(10),
            recentLogs: repos.logs.query({ limit: 50 }),
            includeRawIdentifiers: false,
          });
          logger.info('diagnostics', 'Generated redacted diagnostic report.');
          return sendJson(res, 200, { ok: true, report });
        }

        if (req.method === 'GET' && pathname === '/api/compat/catalog') {
          return sendJson(res, 200, { ok: true, catalog: IPHONE_CATALOG });
        }

        if (req.method === 'GET' && pathname === '/api/compat/rules') {
          return sendJson(res, 200, { ok: true, rules: repos.compat.listAllRules() });
        }

        if (req.method === 'GET' && pathname === '/api/compat/history') {
          const limit = Number(parsedUrl.searchParams.get('limit') || 25);
          return sendJson(res, 200, { ok: true, history: repos.compat.listHistory(limit) });
        }

        if (req.method === 'POST' && pathname === '/api/compat/check') {
          const opts = await readBody(req);
          return sendJson(
            res,
            200,
            checkCompatibility({
              repos,
              logger,
              productType: opts.productType,
              iosVersion: opts.iosVersion,
              buildNumber: opts.buildNumber || '',
              recordHistory: opts.recordHistory !== false,
            })
          );
        }

        if (req.method === 'GET' && pathname === '/api/tools') {
          return sendJson(res, 200, {
            ok: true,
            tools: toolManager.listTools(),
            verifiedFiles: toolManager.listVerifiedFiles(25),
          });
        }

        if (req.method === 'POST' && pathname === '/api/tools/check-updates') {
          return sendJson(res, 200, await toolManager.checkAllUpdates());
        }

        if (req.method === 'POST' && pathname === '/api/tools/check-one-update') {
          const opts = await readBody(req);
          return sendJson(res, 200, await toolManager.checkOneToolUpdate(opts.toolId));
        }

        if (req.method === 'POST' && pathname === '/api/tools/verify-file') {
          const opts = await readBody(req);
          return sendJson(res, 200, await toolManager.verifyLocalFile(opts));
        }

        if (req.method === 'POST' && pathname === '/api/tools/download-official') {
          const opts = await readBody(req);
          const settings = repos.settings.getAll();
          return sendJson(
            res,
            200,
            await toolManager.downloadOfficialAsset({
              toolId: opts.toolId,
              downloadDir: settings.downloadDirectory || paths.defaultDownloadDir,
            })
          );
        }

        if (req.method === 'GET' && pathname === '/api/backup/checklist') {
          return sendJson(res, 200, { ok: true, items: repos.checklist.getAll() });
        }

        if (req.method === 'POST' && pathname === '/api/backup/checklist') {
          const opts = await readBody(req);
          repos.checklist.setItem(opts.itemId, Boolean(opts.completed));
          return sendJson(res, 200, { ok: true, items: repos.checklist.getAll() });
        }

        if (req.method === 'POST' && pathname === '/api/backup/checklist/reset') {
          repos.checklist.resetAll();
          logger.info('backup', 'Backup preparation checklist reset by user.');
          return sendJson(res, 200, { ok: true, items: repos.checklist.getAll() });
        }

        if (req.method === 'GET' && pathname === '/api/backup/default-dirs') {
          const settings = repos.settings.getAll();
          return sendJson(res, 200, { ok: true, directories: listDefaultBackupDirs(settings.backupSearchPath || '') });
        }

        if (req.method === 'POST' && pathname === '/api/backup/inspect') {
          const opts = await readBody(req);
          const result = inspectBackupDirectory(opts.dirPath);
          if (result.ok) {
            logger.info('backup', `Inspected backup directory (${result.backups ? result.backups.length : 0} record(s) found).`);
          }
          return sendJson(res, 200, result);
        }

        if (req.method === 'POST' && pathname === '/api/logs/query') {
          const opts = await readBody(req);
          return sendJson(res, 200, {
            ok: true,
            entries: repos.logs.query(opts),
            modules: repos.logs.listModules(),
          });
        }

        if (req.method === 'POST' && pathname === '/api/logs/export') {
          const opts = await readBody(req);
          const format = opts.format === 'csv' ? 'csv' : 'json';
          const content = format === 'csv' ? logger.exportAsCsv(opts.filters) : logger.exportAsJson(opts.filters);
          logger.info('logs', `Exported logs as ${format.toUpperCase()}.`);
          return sendJson(res, 200, { ok: true, content, format });
        }

        if (req.method === 'POST' && pathname === '/api/logs/clear') {
          repos.logs.clear();
          logger.info('logs', 'Application log history cleared by user.');
          return sendJson(res, 200, { ok: true, entries: repos.logs.query({ limit: 200 }), modules: repos.logs.listModules() });
        }

        if (req.method === 'GET' && pathname === '/api/settings') {
          return sendJson(res, 200, {
            ok: true,
            settings: repos.settings.getAll(),
            defaultDownloadDir: paths.defaultDownloadDir,
          });
        }

        if (req.method === 'POST' && pathname === '/api/settings') {
          const opts = await readBody(req);
          const updates = opts.updates || {};
          const validated = {};
          for (const [k, v] of Object.entries(updates)) {
            const check = sanitizeSettingValue(k, v);
            if (!check.valid) return sendJson(res, 400, { ok: false, error: check.error });
            validated[k] = check.value;
          }
          repos.settings.setMany(validated);
          logger.info('settings', `Updated settings keys: ${Object.keys(validated).join(', ')}`);
          return sendJson(res, 200, { ok: true, settings: repos.settings.getAll() });
        }

        if (req.method === 'GET' && pathname === '/api/settings/db-stats') {
          return sendJson(res, 200, { ok: true, stats: db.getStats() });
        }

        if (req.method === 'POST' && pathname === '/api/settings/reset-db') {
          db.resetUserData();
          logger.info('database', 'User data reset to defaults.');
          return sendJson(res, 200, { ok: true, settings: repos.settings.getAll(), stats: db.getStats() });
        }

        return sendJson(res, 404, { ok: false, error: `Unknown API endpoint: ${pathname}` });
      } catch (err) {
        logger.error('preview-api', err.message);
        return sendJson(res, 500, { ok: false, error: err.message });
      }
    }

    // Serve built static assets from dist/ (also strip optional subpath prefixes like /preview/4177/)
    let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const assetMatch = rel.match(/(?:^|\/)(assets\/.+)$/);
    if (assetMatch) {
      rel = assetMatch[1];
    }
    const safePath = path.resolve(DIST_DIR, rel);
    if (!safePath.startsWith(DIST_DIR + path.sep) && safePath !== DIST_DIR) {
      res.writeHead(403);
      return res.end('Forbidden');
    }

    let fileToServe = safePath;
    if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
      const extGuess = path.extname(rel);
      if (extGuess && extGuess !== '.html') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Not found');
      }
      fileToServe = path.join(DIST_DIR, 'index.html');
    }
    if (!fs.existsSync(fileToServe)) {
      res.writeHead(404);
      return res.end('Frontend build missing. Run `npm run build` first.');
    }
    const ext = path.extname(fileToServe);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      // Relax connect-src to allow relative same-origin /api/* in preview proxy
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(fileToServe).pipe(res);
  });

  server.listen(PORT, HOST, () => {
    console.log(`iOS Jailbreak Assistant companion preview listening on http://${HOST}:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start companion backend:', err);
  process.exit(1);
});
