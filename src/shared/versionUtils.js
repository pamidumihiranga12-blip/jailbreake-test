'use strict';

/**
 * Parse an iOS version string (e.g. "16.6.1", "17.0", "26.0.1") into numeric tuple.
 * Returns null if invalid.
 */
function parseVersion(version) {
  if (typeof version !== 'string') return null;
  const trimmed = version.trim();
  const match = trimmed.match(/^(\d{1,2})(?:\.(\d{1,2}))?(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = match[2] !== undefined ? Number(match[2]) : 0;
  const patch = match[3] !== undefined ? Number(match[3]) : 0;
  if ([major, minor, patch].some((n) => Number.isNaN(n) || n < 0 || n > 99)) {
    return null;
  }
  return { major, minor, patch, raw: trimmed };
}

/**
 * Compare two iOS version strings.
 * Returns -1 if a < b, 0 if a === b, 1 if a > b. Throws on invalid input.
 */
function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) {
    throw new Error(`Invalid iOS version comparison: "${a}" vs "${b}"`);
  }
  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;
  return 0;
}

/**
 * Inclusive range check: min <= target <= max
 */
function isVersionInRange(target, min, max) {
  if (!target || !min || !max) return false;
  try {
    return compareVersions(target, min) >= 0 && compareVersions(target, max) <= 0;
  } catch {
    return false;
  }
}

/**
 * Normalize build string (e.g., "20h18" -> "20H18").
 */
function normalizeBuild(build) {
  if (typeof build !== 'string') return '';
  return build.trim().toUpperCase();
}

/**
 * Check if a build number matches a comma-separated list of constraints.
 * Empty constraint means "any build in the version range".
 * Prefix "!" means "exclude build".
 */
function matchesBuildConstraint(build, constraint) {
  if (!constraint || !constraint.trim()) return true;
  const normalized = normalizeBuild(build);
  const tokens = constraint
    .split(',')
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);

  const excludes = tokens.filter((t) => t.startsWith('!')).map((t) => t.slice(1));
  const includes = tokens.filter((t) => !t.startsWith('!'));

  if (normalized && excludes.includes(normalized)) return false;
  if (includes.length === 0) return true;
  if (!normalized) return false;
  return includes.includes(normalized);
}

/**
 * Compare two release tag versions roughly (handles "v2.4", "3.0.13", "1.1.7-3").
 */
function compareReleaseTags(a, b) {
  const clean = (v) => String(v || '').trim().replace(/^v/i, '').split('-')[0];
  const pa = clean(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = clean(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na !== nb) return na < nb ? -1 : 1;
  }
  return 0;
}

module.exports = {
  parseVersion,
  compareVersions,
  isVersionInRange,
  normalizeBuild,
  matchesBuildConstraint,
  compareReleaseTags,
};
