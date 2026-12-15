'use strict';

const { APP_INFO } = require('../../shared/constants');
const { redactSensitiveObject } = require('./securityGuard');

function buildDiagnosticReport({ device, dbStats, settings, compatHistory, verifiedFiles, recentLogs, includeRawIdentifiers = false }) {
  const safeDevice = device
    ? (includeRawIdentifiers ? device : {
        ...device,
        identifiers: {
          redacted: true,
          udid: device.identifiers && device.identifiers.udid ? '[REDACTED]' : null,
          serialNumber: device.identifiers && device.identifiers.serialNumber ? '[REDACTED]' : null,
          ecid: device.identifiers && device.identifiers.ecid ? '[REDACTED]' : null,
        },
      })
    : null;

  return {
    generatedAt: new Date().toISOString(),
    application: APP_INFO,
    host: {
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
    },
    database: dbStats,
    settings: redactSensitiveObject(settings || {}),
    connectedDevice: safeDevice,
    recentCompatibilityChecks: (compatHistory || []).slice(0, 10),
    recentHashVerifications: (verifiedFiles || []).slice(0, 10),
    recentLogs: (recentLogs || []).slice(0, 50),
  };
}

module.exports = { buildDiagnosticReport };
