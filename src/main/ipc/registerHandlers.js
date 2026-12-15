'use strict';

const fs = require('fs');
const { APP_INFO, IPC_CHANNELS, SECURITY_RESTRICTIONS } = require('../../shared/constants');
const { IPHONE_CATALOG } = require('../../shared/deviceCatalog');
const { sanitizeSettingValue } = require('../../shared/validators');
const { detectConnectedDevice } = require('../services/deviceDetection');
const { checkCompatibility } = require('../services/compatibilityEngine');
const { inspectBackupDirectory, listDefaultBackupDirs } = require('../services/backupService');
const { buildDiagnosticReport } = require('../services/diagnosticsService');
const { assertSafeExternalUrl } = require('../services/securityGuard');

function wrap(logger, channel, fn) {
  return async (event, payload) => {
    try {
      return await fn(event, payload || {});
    } catch (err) {
      if (logger) {
        logger.error('ipc', `Handler error on ${channel}: ${err.message}`);
      }
      return { ok: false, error: err.message || 'Unexpected internal error.' };
    }
  };
}

function registerIpcHandlers({ ipcMain, dialog, shell, getMainWindow, backend }) {
  const { paths, db, repos, logger, toolManager } = backend;

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, wrap(logger, IPC_CHANNELS.APP_GET_INFO, async () => ({
    ok: true,
    info: {
      ...APP_INFO,
      platform: process.platform,
      arch: process.arch,
      electronVersion: process.versions.electron || null,
      nodeVersion: process.versions.node,
      defaultDownloadDir: paths.defaultDownloadDir,
      mode: 'electron',
      securityRestrictions: SECURITY_RESTRICTIONS,
    },
  })));

  ipcMain.handle(IPC_CHANNELS.DEVICE_SCAN, wrap(logger, IPC_CHANNELS.DEVICE_SCAN, async (_e, opts) => {
    const settings = repos.settings.getAll();
    const redact = typeof opts.redactSensitive === 'boolean'
      ? opts.redactSensitive
      : Boolean(settings.redactSensitiveByDefault);
    const device = await detectConnectedDevice({
      libimobiledevicePath: settings.libimobiledevicePath || '',
      redactSensitive: redact,
    });

    // Only log history when a device is actually connected OR when explicitly triggered with recordHistory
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
        notes: device.usbModeLabel || null,
      });
      logger.info('device', `Detected ${device.modelName || 'Apple device'} in ${device.connectionMode} mode via ${device.backendsUsed.join(', ')}`);
    } else if (opts.manual) {
      logger.info('device', 'Manual USB scan completed: no iOS device detected.');
    }

    return { ok: true, device };
  }));

  ipcMain.handle(IPC_CHANNELS.DEVICE_HISTORY, wrap(logger, IPC_CHANNELS.DEVICE_HISTORY, async (_e, opts) => ({
    ok: true,
    history: repos.devices.listHistory(opts.limit || 20),
  })));

  ipcMain.handle(IPC_CHANNELS.DEVICE_EXPORT_DIAGNOSTICS, wrap(logger, IPC_CHANNELS.DEVICE_EXPORT_DIAGNOSTICS, async (_e, opts) => {
    const win = getMainWindow();
    const settings = repos.settings.getAll();
    const device = await detectConnectedDevice({
      libimobiledevicePath: settings.libimobiledevicePath || '',
      redactSensitive: !opts.includeRawIdentifiers,
    });
    const report = buildDiagnosticReport({
      device,
      dbStats: db.getStats(),
      settings,
      compatHistory: repos.compat.listHistory(10),
      verifiedFiles: repos.verifiedFiles.listRecent(10),
      recentLogs: repos.logs.query({ limit: 50 }),
      includeRawIdentifiers: Boolean(opts.includeRawIdentifiers),
    });

    const saveRes = await dialog.showSaveDialog(win, {
      title: 'Export Diagnostic Report',
      defaultPath: `ios-jb-assistant-diagnostics-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON Report', extensions: ['json'] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: true, canceled: true };
    }
    fs.writeFileSync(saveRes.filePath, JSON.stringify(report, null, 2), 'utf8');
    logger.info('diagnostics', 'Exported diagnostic report to disk.', {
      redacted: !opts.includeRawIdentifiers,
    });
    return { ok: true, savedPath: saveRes.filePath };
  }));

  ipcMain.handle(IPC_CHANNELS.COMPAT_CHECK, wrap(logger, IPC_CHANNELS.COMPAT_CHECK, async (_e, opts) =>
    checkCompatibility({
      repos,
      logger,
      productType: opts.productType,
      iosVersion: opts.iosVersion,
      buildNumber: opts.buildNumber || '',
      recordHistory: opts.recordHistory !== false,
    })
  ));

  ipcMain.handle(IPC_CHANNELS.COMPAT_RULES, wrap(logger, IPC_CHANNELS.COMPAT_RULES, async () => ({
    ok: true,
    rules: repos.compat.listAllRules(),
  })));

  ipcMain.handle(IPC_CHANNELS.COMPAT_HISTORY, wrap(logger, IPC_CHANNELS.COMPAT_HISTORY, async (_e, opts) => ({
    ok: true,
    history: repos.compat.listHistory(opts.limit || 25),
  })));

  ipcMain.handle(IPC_CHANNELS.COMPAT_CATALOG, wrap(logger, IPC_CHANNELS.COMPAT_CATALOG, async () => ({
    ok: true,
    catalog: IPHONE_CATALOG,
  })));

  ipcMain.handle(IPC_CHANNELS.TOOLS_LIST, wrap(logger, IPC_CHANNELS.TOOLS_LIST, async () => ({
    ok: true,
    tools: toolManager.listTools(),
    verifiedFiles: toolManager.listVerifiedFiles(25),
  })));

  ipcMain.handle(IPC_CHANNELS.TOOLS_CHECK_UPDATES, wrap(logger, IPC_CHANNELS.TOOLS_CHECK_UPDATES, async () =>
    toolManager.checkAllUpdates()
  ));

  ipcMain.handle(IPC_CHANNELS.TOOLS_CHECK_ONE_UPDATE, wrap(logger, IPC_CHANNELS.TOOLS_CHECK_ONE_UPDATE, async (_e, opts) =>
    toolManager.checkOneToolUpdate(opts.toolId)
  ));

  ipcMain.handle(IPC_CHANNELS.TOOLS_VERIFY_LOCAL_FILE, wrap(logger, IPC_CHANNELS.TOOLS_VERIFY_LOCAL_FILE, async (_e, opts) =>
    toolManager.verifyLocalFile({
      filePath: opts.filePath,
      toolId: opts.toolId || '',
      expectedHash: opts.expectedHash || '',
      algorithm: opts.algorithm || 'sha256',
    })
  ));

  ipcMain.handle(IPC_CHANNELS.TOOLS_DOWNLOAD_OFFICIAL, wrap(logger, IPC_CHANNELS.TOOLS_DOWNLOAD_OFFICIAL, async (event, opts) => {
    const settings = repos.settings.getAll();
    const downloadDir = settings.downloadDirectory || paths.defaultDownloadDir;
    return toolManager.downloadOfficialAsset({
      toolId: opts.toolId,
      downloadDir,
      onProgress: (progress) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send(IPC_CHANNELS.TOOLS_DOWNLOAD_PROGRESS, progress);
        }
      },
    });
  }));

  ipcMain.handle(IPC_CHANNELS.TOOLS_OPEN_EXTERNAL, wrap(logger, IPC_CHANNELS.TOOLS_OPEN_EXTERNAL, async (_e, opts) => {
    const safeUrl = assertSafeExternalUrl(opts.url);
    await shell.openExternal(safeUrl);
    logger.info('security', `Opened verified external URL: ${safeUrl}`);
    return { ok: true, opened: safeUrl };
  }));

  ipcMain.handle(IPC_CHANNELS.BACKUP_GET_CHECKLIST, wrap(logger, IPC_CHANNELS.BACKUP_GET_CHECKLIST, async () => ({
    ok: true,
    items: repos.checklist.getAll(),
  })));

  ipcMain.handle(IPC_CHANNELS.BACKUP_SET_CHECKLIST_ITEM, wrap(logger, IPC_CHANNELS.BACKUP_SET_CHECKLIST_ITEM, async (_e, opts) => {
    repos.checklist.setItem(opts.itemId, Boolean(opts.completed));
    return { ok: true, items: repos.checklist.getAll() };
  }));

  ipcMain.handle(IPC_CHANNELS.BACKUP_RESET_CHECKLIST, wrap(logger, IPC_CHANNELS.BACKUP_RESET_CHECKLIST, async () => {
    repos.checklist.resetAll();
    logger.info('backup', 'Backup preparation checklist reset by user.');
    return { ok: true, items: repos.checklist.getAll() };
  }));

  ipcMain.handle(IPC_CHANNELS.BACKUP_LIST_DEFAULT_DIRS, wrap(logger, IPC_CHANNELS.BACKUP_LIST_DEFAULT_DIRS, async () => {
    const settings = repos.settings.getAll();
    return {
      ok: true,
      directories: listDefaultBackupDirs(settings.backupSearchPath || ''),
    };
  }));

  ipcMain.handle(IPC_CHANNELS.BACKUP_INSPECT_DIR, wrap(logger, IPC_CHANNELS.BACKUP_INSPECT_DIR, async (_e, opts) => {
    const result = inspectBackupDirectory(opts.dirPath);
    if (result.ok) {
      logger.info('backup', `Inspected backup directory (${result.backups ? result.backups.length : 0} record(s) found).`);
    }
    return result;
  }));

  ipcMain.handle(IPC_CHANNELS.LOGS_QUERY, wrap(logger, IPC_CHANNELS.LOGS_QUERY, async (_e, opts) => ({
    ok: true,
    entries: repos.logs.query(opts),
    modules: repos.logs.listModules(),
  })));

  ipcMain.handle(IPC_CHANNELS.LOGS_EXPORT, wrap(logger, IPC_CHANNELS.LOGS_EXPORT, async (_e, opts) => {
    const win = getMainWindow();
    const format = opts.format === 'csv' ? 'csv' : 'json';
    const saveRes = await dialog.showSaveDialog(win, {
      title: 'Export Application Logs',
      defaultPath: `ios-jb-assistant-logs-${new Date().toISOString().slice(0, 10)}.${format}`,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: true, canceled: true };
    }
    const content = format === 'csv' ? logger.exportAsCsv(opts.filters) : logger.exportAsJson(opts.filters);
    fs.writeFileSync(saveRes.filePath, content, 'utf8');
    logger.info('logs', `Exported logs as ${format.toUpperCase()}.`);
    return { ok: true, savedPath: saveRes.filePath };
  }));

  ipcMain.handle(IPC_CHANNELS.LOGS_CLEAR, wrap(logger, IPC_CHANNELS.LOGS_CLEAR, async () => {
    repos.logs.clear();
    logger.info('logs', 'Application log history cleared by user.');
    return { ok: true, entries: repos.logs.query({ limit: 200 }), modules: repos.logs.listModules() };
  }));

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, wrap(logger, IPC_CHANNELS.SETTINGS_GET, async () => ({
    ok: true,
    settings: repos.settings.getAll(),
    defaultDownloadDir: paths.defaultDownloadDir,
  })));

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, wrap(logger, IPC_CHANNELS.SETTINGS_UPDATE, async (_e, opts) => {
    const updates = opts.updates || {};
    const validated = {};
    for (const [key, value] of Object.entries(updates)) {
      const check = sanitizeSettingValue(key, value);
      if (!check.valid) return { ok: false, error: check.error };
      validated[key] = check.value;
    }
    repos.settings.setMany(validated);
    logger.info('settings', `Updated settings keys: ${Object.keys(validated).join(', ')}`);
    return { ok: true, settings: repos.settings.getAll() };
  }));

  ipcMain.handle(IPC_CHANNELS.SETTINGS_DB_STATS, wrap(logger, IPC_CHANNELS.SETTINGS_DB_STATS, async () => ({
    ok: true,
    stats: db.getStats(),
  })));

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET_DB, wrap(logger, IPC_CHANNELS.SETTINGS_RESET_DB, async () => {
    db.resetUserData();
    logger.info('database', 'User history, logs, checklist, and settings were reset to defaults.');
    return { ok: true, settings: repos.settings.getAll(), stats: db.getStats() };
  }));

  ipcMain.handle(IPC_CHANNELS.DIALOG_SELECT_FILE, wrap(logger, IPC_CHANNELS.DIALOG_SELECT_FILE, async (_e, opts) => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win, {
      title: opts.title || 'Select File to Verify',
      properties: ['openFile'],
      filters: opts.filters || [
        { name: 'Jailbreak & Firmware Archives', extensions: ['ipa', 'tipa', 'iso', 'exe', 'tar', 'deb', 'zip'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (res.canceled || !res.filePaths.length) return { ok: true, canceled: true, path: null };
    return { ok: true, canceled: false, path: res.filePaths[0] };
  }));

  ipcMain.handle(IPC_CHANNELS.DIALOG_SELECT_DIR, wrap(logger, IPC_CHANNELS.DIALOG_SELECT_DIR, async (_e, opts) => {
    const win = getMainWindow();
    const res = await dialog.showOpenDialog(win, {
      title: opts.title || 'Select Directory',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths.length) return { ok: true, canceled: true, path: null };
    return { ok: true, canceled: false, path: res.filePaths[0] };
  }));
}

module.exports = { registerIpcHandlers };
