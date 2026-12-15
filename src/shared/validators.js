'use strict';

const { parseVersion } = require('./versionUtils');
const { ALLOWED_EXTERNAL_DOMAINS, ALLOWED_DOWNLOAD_HOSTS } = require('./constants');

const PRODUCT_TYPE_REGEX = /^iPhone\d{1,2},\d{1,2}$/;
const BUILD_NUMBER_REGEX = /^\d{2}[A-Z]\d{1,5}[a-z]?$/i;
const SHA256_REGEX = /^[a-fA-F0-9]{64}$/;
const SHA1_REGEX = /^[a-fA-F0-9]{40}$/;

function validateProductType(value) {
  if (typeof value !== 'string') return { valid: false, error: 'Device identifier must be text.' };
  const cleaned = value.trim();
  if (!PRODUCT_TYPE_REGEX.test(cleaned)) {
    return { valid: false, error: 'Invalid device identifier format (expected e.g. iPhone14,2).' };
  }
  return { valid: true, value: cleaned };
}

function validateIosVersion(value) {
  if (typeof value !== 'string') return { valid: false, error: 'iOS version must be text.' };
  const parsed = parseVersion(value);
  if (!parsed) {
    return { valid: false, error: 'Invalid iOS version format (expected e.g. 16.6.1 or 18.7.1).' };
  }
  return { valid: true, value: parsed.raw, parsed };
}

function validateBuildNumber(value, optional = true) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return optional
      ? { valid: true, value: '' }
      : { valid: false, error: 'Build number is required.' };
  }
  const cleaned = String(value).trim();
  if (!BUILD_NUMBER_REGEX.test(cleaned)) {
    return { valid: false, error: 'Invalid Apple build number format (expected e.g. 20G81 or 20H18).' };
  }
  return { valid: true, value: cleaned.toUpperCase() };
}

function validateHash(value, algorithm = 'sha256') {
  if (typeof value !== 'string') return { valid: false, error: 'Hash must be text.' };
  const cleaned = value.trim().replace(/^(sha256|sha1):/i, '');
  if (algorithm === 'sha1') {
    if (!SHA1_REGEX.test(cleaned)) {
      return { valid: false, error: 'Invalid SHA-1 digest (expected 40 hex characters).' };
    }
  } else if (!SHA256_REGEX.test(cleaned)) {
    return { valid: false, error: 'Invalid SHA-256 digest (expected 64 hex characters).' };
  }
  return { valid: true, value: cleaned.toLowerCase() };
}

function isAllowedExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_EXTERNAL_DOMAINS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

function isAllowedDownloadUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_DOWNLOAD_HOSTS.includes(host);
  } catch {
    return false;
  }
}

function validateFilePath(value) {
  if (typeof value !== 'string') return { valid: false, error: 'Path must be text.' };
  const cleaned = value.trim();
  if (!cleaned) return { valid: false, error: 'Path cannot be empty.' };
  if (cleaned.includes('\0')) return { valid: false, error: 'Path contains invalid null byte.' };
  if (cleaned.length > 512) return { valid: false, error: 'Path exceeds maximum allowed length.' };
  return { valid: true, value: cleaned };
}

function sanitizeFilename(name) {
  if (typeof name !== 'string') return 'download.bin';
  const base = name.split(/[/\\]/).pop() || 'download.bin';
  return base.replace(/\.\.+/g, '.').replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '').slice(0, 140) || 'download.bin';
}

function sanitizeSettingValue(key, value) {
  switch (key) {
    case 'libimobiledevicePath':
    case 'backupSearchPath':
    case 'downloadDirectory':
      return typeof value === 'string' && value.length <= 512 && !value.includes('\0')
        ? { valid: true, value: value.trim() }
        : { valid: false, error: `Invalid directory path for ${key}.` };
    case 'autoRefreshEnabled':
    case 'redactSensitiveByDefault':
    case 'requireHashCheckNotice':
    case 'confirmBeforeExternalLinks':
      return typeof value === 'boolean'
        ? { valid: true, value }
        : { valid: false, error: `Expected boolean for ${key}.` };
    case 'autoRefreshIntervalSec': {
      const n = Number(value);
      return Number.isInteger(n) && n >= 5 && n <= 300
        ? { valid: true, value: n }
        : { valid: false, error: 'Refresh interval must be an integer between 5 and 300 seconds.' };
    }
    case 'logRetentionDays': {
      const n = Number(value);
      return Number.isInteger(n) && n >= 1 && n <= 365
        ? { valid: true, value: n }
        : { valid: false, error: 'Log retention must be between 1 and 365 days.' };
    }
    default:
      return { valid: false, error: `Unknown setting key: ${key}` };
  }
}

module.exports = {
  validateProductType,
  validateIosVersion,
  validateBuildNumber,
  validateHash,
  isAllowedExternalUrl,
  isAllowedDownloadUrl,
  validateFilePath,
  sanitizeFilename,
  sanitizeSettingValue,
};
