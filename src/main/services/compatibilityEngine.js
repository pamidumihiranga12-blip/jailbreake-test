'use strict';

const { lookupDeviceByProductType, getSocGroup } = require('../../shared/deviceCatalog');
const { isVersionInRange, matchesBuildConstraint, normalizeBuild, compareVersions } = require('../../shared/versionUtils');
const { validateProductType, validateIosVersion, validateBuildNumber } = require('../../shared/validators');
const { APP_INFO } = require('../../shared/constants');

/**
 * Evaluate verified jailbreak compatibility directly from SQLite rules.
 * Never fabricates compatibility results; explicitly reports source and verification date.
 */
function checkCompatibility({ repos, logger, productType, iosVersion, buildNumber = '', recordHistory = true }) {
  const ptVal = validateProductType(productType);
  if (!ptVal.valid) {
    return { ok: false, error: ptVal.error };
  }
  const verVal = validateIosVersion(iosVersion);
  if (!verVal.valid) {
    return { ok: false, error: verVal.error };
  }
  const buildVal = validateBuildNumber(buildNumber, true);
  if (!buildVal.valid) {
    return { ok: false, error: buildVal.error };
  }

  const device = lookupDeviceByProductType(ptVal.value);
  if (!device) {
    return {
      ok: true,
      result: {
        checkedAt: new Date().toISOString(),
        device: {
          productType: ptVal.value,
          modelName: 'Unknown iPhone Identifier',
          soc: null,
          architecture: null,
          checkm8Vulnerable: null,
          socGroup: 'unknown',
        },
        input: {
          productType: ptVal.value,
          iosVersion: verVal.value,
          buildNumber: buildVal.value || null,
        },
        overallStatus: 'unknown',
        headline: 'Unrecognized device identifier',
        explanation: `The identifier "${ptVal.value}" is not present in the verified local hardware catalog (last verified ${APP_INFO.lastCatalogVerification}). Check official documentation on The Apple Wiki or AppleDB before proceeding.`,
        matchedMethods: [],
        advisories: [],
        sources: [
          { name: 'ios.cfw.guide', url: 'https://ios.cfw.guide/faq/', verifiedAt: APP_INFO.lastCatalogVerification },
          { name: 'AppleDB', url: 'https://appledb.dev/', verifiedAt: APP_INFO.lastCatalogVerification },
        ],
        catalogVerifiedAt: APP_INFO.lastCatalogVerification,
      },
    };
  }

  const socGroup = getSocGroup(device.soc);
  const rules = repos.compat.listRulesBySocGroup(socGroup);
  const toolsById = new Map(repos.tools.list().map((t) => [t.id, t]));
  const normalizedBuild = normalizeBuild(buildVal.value);

  // Check if entered iOS version falls outside device's known shipped/max iOS range
  const advisories = [];
  try {
    if (compareVersions(verVal.value, device.minIos) < 0) {
      advisories.push({
        level: 'warning',
        message: `${device.name} shipped with iOS ${device.minIos} or newer. Verify the iOS version (${verVal.value}) was entered accurately.`,
      });
    }
    if (compareVersions(verVal.value, device.maxIos) > 0) {
      advisories.push({
        level: 'warning',
        message: `iOS ${verVal.value} is newer than the last verified maximum (${device.maxIos}) recorded for ${device.name} on ${APP_INFO.lastCatalogVerification}. Treat results as unverified until confirmed upstream.`,
      });
    }
  } catch {
    // ignore comparison errors
  }

  // Yellow iPhone 14 / 14 Plus 16.3 (20D50) build-specific advisory
  if (
    ['iPhone14,7', 'iPhone14,8'].includes(device.id) &&
    verVal.value === '16.3' &&
    normalizedBuild === '20D50'
  ) {
    advisories.push({
      level: 'info',
      message: 'Build 20D50 detected on iPhone 14 / 14 Plus (Yellow variant): TrollInstallerX requires the special TrollInstallerX-20D50.ipa asset from the official release.',
    });
  }

  // Match rules by inclusive version range AND optional build constraint
  const exactMatches = rules.filter(
    (r) =>
      isVersionInRange(verVal.value, r.ios_min, r.ios_max) &&
      matchesBuildConstraint(normalizedBuild, r.build_constraint)
  );

  // Identify build-specific rules that could apply if the user did not supply a build number
  const buildSpecificCandidates = !normalizedBuild
    ? rules.filter(
        (r) =>
          isVersionInRange(verVal.value, r.ios_min, r.ios_max) &&
          r.build_constraint &&
          r.build_constraint.trim().length > 0
      )
    : [];

  if (buildSpecificCandidates.length > 0) {
    const builds = [...new Set(buildSpecificCandidates.map((r) => r.build_constraint))].join(', ');
    advisories.push({
      level: 'info',
      message: `Build-specific rule exists for iOS ${verVal.value} (build ${builds}). Enter the exact build number (Settings → General → About → iOS Version) for exact matching.`,
    });
  }

  const supportedMatches = exactMatches.filter((r) => r.support_level === 'supported' || r.support_level === 'partial');
  const unsupportedMatches = exactMatches.filter((r) => r.support_level === 'unsupported');

  let overallStatus = 'unverified';
  let headline = 'No verified rule matches this exact version';
  let explanation = `No upstream-verified compatibility rule covers ${device.name} (${device.soc}) on iOS ${verVal.value}${normalizedBuild ? ` (${normalizedBuild})` : ''} in the local catalog (verified ${APP_INFO.lastCatalogVerification}). Do not assume compatibility — verify on ios.cfw.guide.`;

  if (supportedMatches.length > 0) {
    const hasFull = supportedMatches.some((r) => r.support_level === 'supported');
    overallStatus = hasFull ? 'supported' : 'partial';
    const primary = supportedMatches.find((r) => r.recommended) || supportedMatches[0];
    headline = hasFull
      ? `Compatible — ${primary.method_name}`
      : `Compatible with major restrictions — ${primary.method_name}`;
    explanation = primary.summary;
  } else if (unsupportedMatches.length > 0) {
    overallStatus = 'unsupported';
    headline = 'No public jailbreak available';
    explanation = unsupportedMatches[0].summary;
  }

  const matchedMethods = exactMatches.map((r) => {
    const tool = r.tool_id ? toolsById.get(r.tool_id) : null;
    return {
      ruleId: r.id,
      methodName: r.method_name,
      supportLevel: r.support_level,
      recommended: r.recommended,
      iosRange: r.ios_min === r.ios_max ? r.ios_min : `${r.ios_min} – ${r.ios_max}`,
      buildConstraint: r.build_constraint || null,
      architectureNote: r.architecture_note,
      summary: r.summary,
      limitations: r.limitations,
      prepSteps: r.prep_steps,
      sourceName: r.source_name,
      sourceUrl: r.source_url,
      verifiedAt: r.verified_at,
      tool: tool
        ? {
            id: tool.id,
            name: tool.name,
            latestVersion: tool.latest_version,
            latestReleaseDate: tool.latest_release_date,
            status: tool.status,
            officialUrl: tool.official_url,
            docsUrl: tool.docs_url,
            releaseUrl: tool.release_url,
            sha256: tool.primary_asset_sha256,
            sha1: tool.primary_asset_sha1,
          }
        : null,
    };
  });

  // Deduplicated sources list
  const sourceMap = new Map();
  for (const m of matchedMethods) {
    sourceMap.set(m.sourceUrl, { name: m.sourceName, url: m.sourceUrl, verifiedAt: m.verifiedAt });
  }
  if (sourceMap.size === 0) {
    sourceMap.set('https://ios.cfw.guide/faq/', {
      name: 'ios.cfw.guide (FAQ)',
      url: 'https://ios.cfw.guide/faq/',
      verifiedAt: APP_INFO.lastCatalogVerification,
    });
  }

  const result = {
    checkedAt: new Date().toISOString(),
    device: {
      productType: device.id,
      modelName: device.name,
      soc: device.soc,
      socGroup,
      architecture: device.arch,
      releaseYear: device.year,
      minIos: device.minIos,
      maxIos: device.maxIos,
      checkm8Vulnerable: device.checkm8,
      buttonLayout: device.buttonLayout,
    },
    input: {
      productType: device.id,
      iosVersion: verVal.value,
      buildNumber: normalizedBuild || null,
    },
    overallStatus,
    headline,
    explanation,
    matchedMethods,
    advisories,
    sources: Array.from(sourceMap.values()),
    catalogVerifiedAt: APP_INFO.lastCatalogVerification,
  };

  if (recordHistory) {
    repos.compat.recordCheck({
      checkedAt: result.checkedAt,
      productType: device.id,
      modelName: device.name,
      soc: device.soc,
      iosVersion: verVal.value,
      buildNumber: normalizedBuild || null,
      overallStatus,
      matchedCount: supportedMatches.length,
      matchedTools: supportedMatches.map((m) => m.method_name),
      sourceSnapshot: result.sources.map((s) => `${s.name} (${s.verifiedAt})`).join('; '),
    });
    if (logger) {
      logger.info('compatibility', `Checked ${device.name} (${device.id}) on iOS ${verVal.value}${normalizedBuild ? ` (${normalizedBuild})` : ''} -> ${overallStatus}`, {
        soc: device.soc,
        matchedMethods: supportedMatches.map((m) => m.method_name),
      });
    }
  }

  return { ok: true, result };
}

module.exports = { checkCompatibility };
