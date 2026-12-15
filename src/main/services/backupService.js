'use strict';

const fs = require('fs');
const path = require('path');
const { getDefaultAppleBackupDirs } = require('../config/paths');
const { lookupDeviceByProductType } = require('../../shared/deviceCatalog');
const { validateFilePath } = require('../../shared/validators');
const { parsePlistBuffer } = require('./deviceDetection/plistCodec');
const { redactUserPath } = require('./securityGuard');

function readPlistSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    const buf = fs.readFileSync(filePath);
    return parsePlistBuffer(buf);
  } catch (err) {
    return { __parseError: err.message };
  }
}

/**
 * Shallowly estimate directory size without traversing excessive symlink loops (capped for responsiveness).
 */
function calculateFolderSizeCapped(dirPath, maxEntries = 15000) {
  let totalBytes = 0;
  let fileCount = 0;
  let truncated = false;
  const stack = [dirPath];

  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (fileCount >= maxEntries) {
        truncated = true;
        return { totalBytes, fileCount, truncated };
      }
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        try {
          totalBytes += fs.statSync(full).size;
          fileCount += 1;
        } catch {
          // skip unreadable file
        }
      }
    }
  }
  return { totalBytes, fileCount, truncated };
}

/**
 * Inspect an Apple MobileSync backup root folder (or single backup subfolder).
 * Reads ONLY non-private metadata from Info.plist, Manifest.plist, and Status.plist.
 * Never reads SMS, photos, contacts, or Keychain databases.
 */
function inspectBackupDirectory(rawDirPath) {
  const val = validateFilePath(rawDirPath);
  if (!val.valid) return { ok: false, error: val.error };

  const targetDir = path.resolve(val.value);
  if (!fs.existsSync(targetDir)) {
    return {
      ok: true,
      exists: false,
      directory: redactUserPath(targetDir),
      backups: [],
      message: 'Backup directory does not exist on this system yet. Create a local backup in Apple Devices or iTunes first.',
    };
  }

  let stat;
  try {
    stat = fs.statSync(targetDir);
  } catch (err) {
    return { ok: false, error: `Cannot access backup folder: ${err.message}` };
  }
  if (!stat.isDirectory()) {
    return { ok: false, error: 'Selected backup path is not a directory.' };
  }

  // Allow inspecting either a single backup directory OR the parent MobileSync\Backup folder
  const candidateDirs = [];
  const hasDirectPlist =
    fs.existsSync(path.join(targetDir, 'Manifest.plist')) ||
    fs.existsSync(path.join(targetDir, 'Info.plist')) ||
    fs.existsSync(path.join(targetDir, 'Status.plist'));

  if (hasDirectPlist) {
    candidateDirs.push(targetDir);
  } else {
    try {
      const entries = fs.readdirSync(targetDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const sub = path.join(targetDir, entry.name);
        if (
          fs.existsSync(path.join(sub, 'Manifest.plist')) ||
          fs.existsSync(path.join(sub, 'Info.plist')) ||
          fs.existsSync(path.join(sub, 'Status.plist'))
        ) {
          candidateDirs.push(sub);
        }
      }
    } catch (err) {
      return { ok: false, error: `Failed to read backup directory: ${err.message}` };
    }
  }

  const backups = candidateDirs.map((backupDir) => {
    const folderName = path.basename(backupDir);
    const info = readPlistSafe(path.join(backupDir, 'Info.plist'));
    const manifest = readPlistSafe(path.join(backupDir, 'Manifest.plist'));
    const status = readPlistSafe(path.join(backupDir, 'Status.plist'));
    const manifestDbExists = fs.existsSync(path.join(backupDir, 'Manifest.db'));

    const lockdown = (manifest && !manifest.__parseError && manifest.Lockdown) || {};
    const productType =
      (info && !info.__parseError && info['Product Type']) ||
      lockdown.ProductType ||
      null;
    const catalog = productType ? lookupDeviceByProductType(productType) : null;

    const lastBackupRaw =
      (info && !info.__parseError && info['Last Backup Date']) ||
      (status && !status.__parseError && status.Date) ||
      null;
    const lastBackupDate = lastBackupRaw instanceof Date
      ? lastBackupRaw.toISOString()
      : lastBackupRaw
        ? String(lastBackupRaw)
        : null;

    const isEncrypted =
      manifest && !manifest.__parseError && typeof manifest.IsEncrypted === 'boolean'
        ? manifest.IsEncrypted
        : null;

    const snapshotState =
      status && !status.__parseError && status.SnapshotState
        ? String(status.SnapshotState)
        : null;

    const sizeInfo = calculateFolderSizeCapped(backupDir);
    const errors = [];
    if (info && info.__parseError) errors.push(`Info.plist parse error: ${info.__parseError}`);
    if (manifest && manifest.__parseError) errors.push(`Manifest.plist parse error: ${manifest.__parseError}`);
    if (status && status.__parseError) errors.push(`Status.plist parse error: ${status.__parseError}`);

    const checks = {
      hasInfoPlist: Boolean(info && !info.__parseError),
      hasManifestPlist: Boolean(manifest && !manifest.__parseError),
      hasStatusPlist: Boolean(status && !status.__parseError),
      hasManifestDb: manifestDbExists,
      isComplete: snapshotState === 'finished',
      isEncrypted,
    };

    const healthStatus =
      checks.hasManifestPlist && checks.hasStatusPlist && checks.isComplete && checks.hasManifestDb
        ? 'healthy'
        : checks.hasInfoPlist || checks.hasManifestPlist
          ? 'incomplete'
          : 'invalid';

    return {
      // Redact raw UDID folder name for privacy
      folderIdRedacted: folderName.length > 8 ? `${folderName.slice(0, 4)}••••${folderName.slice(-4)}` : folderName,
      modelName: catalog ? catalog.name : productType || 'Unknown Model',
      productType,
      iosVersion: (info && !info.__parseError && info['Product Version']) || lockdown.ProductVersion || null,
      buildVersion: (info && !info.__parseError && info['Build Version']) || lockdown.BuildVersion || null,
      lastBackupDate,
      backupVersion: (status && !status.__parseError && status.Version) || null,
      snapshotState,
      isEncrypted,
      sizeBytes: sizeInfo.totalBytes,
      fileCount: sizeInfo.fileCount,
      sizeTruncated: sizeInfo.truncated,
      checks,
      healthStatus,
      parseErrors: errors,
    };
  });

  return {
    ok: true,
    exists: true,
    directory: redactUserPath(targetDir),
    backups,
    message: backups.length === 0
      ? 'No MobileSync backup folders containing Info.plist / Manifest.plist were found in this directory.'
      : `Inspected ${backups.length} backup metadata record(s) (private backup contents were NOT read).`,
  };
}

function listDefaultBackupDirs(customPath = '') {
  const dirs = [];
  if (customPath && customPath.trim()) {
    dirs.push({ label: 'Configured Custom Backup Directory', path: customPath.trim(), exists: fs.existsSync(customPath.trim()) });
  }
  for (const d of getDefaultAppleBackupDirs()) {
    dirs.push({ ...d, exists: fs.existsSync(d.path) });
  }
  return dirs;
}

module.exports = {
  inspectBackupDirectory,
  listDefaultBackupDirs,
};
