'use strict';

const path = require('path');
const os = require('os');
const { SENSITIVE_DEVICE_KEYS } = require('../../shared/constants');
const { isAllowedExternalUrl, isAllowedDownloadUrl } = require('../../shared/validators');

function maskValue(value) {
  if (value === null || value === undefined) return null;
  const str = String(value);
  if (!str) return '';
  if (str.length <= 6) return '••••••';
  return `${str.slice(0, 3)}${'•'.repeat(Math.min(Math.max(str.length - 6, 4), 16))}${str.slice(-3)}`;
}

function redactUserPath(filePath) {
  if (!filePath || typeof filePath !== 'string') return '';
  const home = os.homedir();
  if (home && filePath.toLowerCase().startsWith(home.toLowerCase())) {
    return `~${filePath.slice(home.length)}`;
  }
  return path.basename(filePath);
}

function redactSensitiveObject(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    // Redact Apple UDID-like 40-hex or 24-char ECID-format tokens if present in logs
    return obj
      .replace(/\b[0-9a-fA-F]{40}\b/g, '[REDACTED-40HEX]')
      .replace(/\b0000[0-9A-Fa-f]{4}-[0-9A-Fa-f]{16}\b/g, '[REDACTED-UDID]');
  }
  if (Array.isArray(obj)) return obj.map(redactSensitiveObject);
  if (typeof obj !== 'object') return obj;

  const redacted = {};
  const lowerSensitive = new Set(SENSITIVE_DEVICE_KEYS.map((k) => k.toLowerCase()));
  const extraSensitive = new Set([
    'password',
    'token',
    'secret',
    'cookie',
    'authorization',
    'udid',
    'serial',
    'serialnumber',
    'imei',
    'ecid',
    'uniquechipid',
    'uniquedeviceid',
  ]);

  for (const [key, value] of Object.entries(obj)) {
    const k = key.toLowerCase();
    if (lowerSensitive.has(k) || extraSensitive.has(k)) {
      redacted[key] = value ? '[REDACTED]' : null;
    } else {
      redacted[key] = redactSensitiveObject(value);
    }
  }
  return redacted;
}

function assertSafeExternalUrl(url) {
  if (!isAllowedExternalUrl(url)) {
    throw new Error('Blocked external URL: only verified HTTPS official upstream domains are permitted.');
  }
  return url.trim();
}

function assertSafeDownloadUrl(url) {
  if (!isAllowedDownloadUrl(url)) {
    throw new Error('Blocked download URL: direct downloads are restricted to official GitHub release hosts.');
  }
  return url.trim();
}

function assertInsideDirectory(targetPath, baseDir) {
  const resolvedTarget = path.resolve(targetPath);
  const resolvedBase = path.resolve(baseDir);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path traversal rejected: target falls outside permitted directory.');
  }
  return resolvedTarget;
}

module.exports = {
  maskValue,
  redactUserPath,
  redactSensitiveObject,
  assertSafeExternalUrl,
  assertSafeDownloadUrl,
  assertInsideDirectory,
};
