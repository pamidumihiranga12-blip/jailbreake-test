'use strict';

const { lookupDeviceByProductType } = require('../../../shared/deviceCatalog');
const { APPLE_USB_MODES } = require('../../../shared/constants');
const { maskValue } = require('../securityGuard');
const { probeUsbAppleDevices } = require('./usbProbe');
const { listUsbmuxdDevices } = require('./usbmuxdClient');
const { probeLibimobiledevice } = require('./libimobiledevice');

function parseBool(v) {
  if (v === undefined || v === null || v === '') return null;
  const s = String(v).toLowerCase();
  if (s === 'true' || s === '1' || s === 'yes') return true;
  if (s === 'false' || s === '0' || s === 'no') return false;
  return null;
}

function parseIntOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Orchestrates real device detection using:
 * 1) OS USB PnP / lsusb (detects Normal, Recovery, DFU VID:PIDs without native addons)
 * 2) Pure-Node Apple usbmuxd socket client (127.0.0.1:27015 on Windows / /var/run/usbmuxd on Unix)
 * 3) libimobiledevice CLI tools (idevice_id, ideviceinfo, irecovery) when installed
 *
 * NEVER fabricates or simulates device details. Missing fields are explicitly marked unavailable with reason.
 */
async function detectConnectedDevice({ libimobiledevicePath = '', redactSensitive = true } = {}) {
  const scannedAt = new Date().toISOString();

  const [usbResult, usbmuxdResult, libResult] = await Promise.all([
    probeUsbAppleDevices(),
    listUsbmuxdDevices({ timeoutMs: 1800 }),
    probeLibimobiledevice(libimobiledevicePath),
  ]);

  const diagnostics = {
    platform: process.platform,
    usbProbe: {
      available: usbResult.available,
      method: usbResult.method,
      devicesFound: usbResult.devices.length,
      error: usbResult.error,
    },
    usbmuxd: {
      available: usbmuxdResult.available,
      endpoint: usbmuxdResult.endpoint,
      devicesFound: usbmuxdResult.devices.length,
      error: usbmuxdResult.error,
    },
    libimobiledevice: {
      ideviceIdAvailable: libResult.status.ideviceIdAvailable,
      ideviceInfoAvailable: libResult.status.ideviceInfoAvailable,
      irecoveryAvailable: libResult.status.irecoveryAvailable,
      customDirUsed: libResult.status.customDirUsed,
      error: libResult.error,
    },
  };

  // Determine connection mode strictly from observed hardware/protocol evidence
  const usbDfu = usbResult.devices.find((d) => d.mode === 'dfu');
  const usbRecovery = usbResult.devices.find((d) => d.mode === 'recovery');
  const usbNormal = usbResult.devices.find((d) => d.mode === 'normal');

  let irecMode = null;
  if (libResult.recoveryInfo && libResult.recoveryInfo.MODE) {
    const m = String(libResult.recoveryInfo.MODE).toLowerCase();
    if (m.includes('dfu')) irecMode = 'dfu';
    else if (m.includes('recovery')) irecMode = 'recovery';
  }

  let connectionMode = 'disconnected';
  if (usbDfu || irecMode === 'dfu') connectionMode = 'dfu';
  else if (usbRecovery || irecMode === 'recovery') connectionMode = 'recovery';
  else if (
    libResult.udids.length > 0 ||
    usbmuxdResult.devices.length > 0 ||
    usbNormal
  ) {
    connectionMode = 'normal';
  }

  const isConnected = connectionMode !== 'disconnected';
  const backendsUsed = [];
  if (usbResult.devices.length > 0) backendsUsed.push(usbResult.method);
  if (usbmuxdResult.devices.length > 0) backendsUsed.push('usbmuxd');
  if (libResult.deviceInfo) backendsUsed.push('libimobiledevice');
  if (libResult.recoveryInfo) backendsUsed.push('irecovery');

  const rawInfo = libResult.deviceInfo || {};
  const rawBatt = libResult.batteryInfo || {};
  const rawRec = libResult.recoveryInfo || {};

  // ProductType from lockdownd or irecovery
  const productType = rawInfo.ProductType || rawRec.PRODUCT || null;
  const catalogEntry = productType ? lookupDeviceByProductType(productType) : null;

  const modelName = catalogEntry
    ? catalogEntry.name
    : rawInfo.DeviceClass || (rawRec.MODEL ? `Apple Hardware (${rawRec.MODEL})` : null);

  const iosVersion = rawInfo.ProductVersion || null;
  const buildNumber = rawInfo.BuildVersion || null;

  // Battery status (only available via lockdownd in Normal mode when trusted)
  const batteryPercent = parseIntOrNull(rawBatt.BatteryCurrentCapacity);
  const batteryIsCharging = parseBool(rawBatt.BatteryIsCharging);
  const externalChargeCapable = parseBool(rawBatt.ExternalChargeCapable);

  // Sensitive identifiers — redacted when redactSensitive is true
  const rawUdid = rawInfo.UniqueDeviceID || libResult.udids[0] || (usbmuxdResult.devices[0] && usbmuxdResult.devices[0].serialNumber) || null;
  const rawSerial = rawInfo.SerialNumber || rawRec.SRNM || null;
  const rawEcid = rawInfo.UniqueChipID || rawRec.ECID || null;

  const formatSensitive = (val) => (val ? (redactSensitive ? maskValue(val) : val) : null);

  // Build explicit field-level availability explanations (honest telemetry!)
  const unavailableReasons = {};
  if (!isConnected) {
    const baseReason = 'No iPhone detected over USB.';
    unavailableReasons.model = baseReason;
    unavailableReasons.productType = baseReason;
    unavailableReasons.iosVersion = baseReason;
    unavailableReasons.buildNumber = baseReason;
    unavailableReasons.battery = baseReason;
  } else if (connectionMode === 'dfu' || connectionMode === 'recovery') {
    if (!productType) {
      unavailableReasons.model = libResult.status.irecoveryAvailable
        ? 'irecovery did not report device model in this mode.'
        : 'Install irecovery (libirecovery) to read product metadata in Recovery/DFU mode.';
      unavailableReasons.productType = unavailableReasons.model;
    }
    unavailableReasons.iosVersion = `iOS version cannot be queried over lockdownd while in ${connectionMode.toUpperCase()} mode.`;
    unavailableReasons.buildNumber = `Build number cannot be queried while in ${connectionMode.toUpperCase()} mode.`;
    unavailableReasons.battery = `Battery telemetry is unavailable in ${connectionMode.toUpperCase()} mode.`;
  } else {
    // Normal mode
    if (!libResult.status.ideviceInfoAvailable) {
      const hint = 'Requires libimobiledevice (ideviceinfo) installed and device unlocked + trusted.';
      unavailableReasons.model = hint;
      unavailableReasons.productType = hint;
      unavailableReasons.iosVersion = hint;
      unavailableReasons.buildNumber = hint;
      unavailableReasons.battery = hint;
    } else if (!rawInfo.ProductType) {
      const lockErr = libResult.error || 'Unlock the iPhone, tap "Trust This Computer", and enter your passcode to authorize lockdownd.';
      unavailableReasons.model = lockErr;
      unavailableReasons.productType = lockErr;
      unavailableReasons.iosVersion = lockErr;
      unavailableReasons.buildNumber = lockErr;
      unavailableReasons.battery = lockErr;
    } else if (batteryPercent === null) {
      unavailableReasons.battery = 'com.apple.mobile.battery domain did not return charge percentage.';
    }
  }

  // USB mode label
  let usbModeLabel = null;
  if (usbDfu) usbModeLabel = APPLE_USB_MODES[usbDfu.productId]?.label || usbDfu.label;
  else if (usbRecovery) usbModeLabel = APPLE_USB_MODES[usbRecovery.productId]?.label || usbRecovery.label;
  else if (usbNormal) usbModeLabel = APPLE_USB_MODES[usbNormal.productId]?.label || usbNormal.label;
  else if (usbmuxdResult.devices.length > 0) {
    const pid = usbmuxdResult.devices[0].productIdHex;
    usbModeLabel = (pid && APPLE_USB_MODES[pid]?.label) || 'Normal Mode (usbmuxd)';
  }

  const device = {
    scannedAt,
    connected: isConnected,
    connectionMode,
    connectionLabel:
      connectionMode === 'dfu'
        ? 'DFU Mode (SecureROM)'
        : connectionMode === 'recovery'
          ? 'Recovery Mode (iBoot)'
          : connectionMode === 'normal'
            ? 'Connected (Normal Mode)'
            : 'No Device Connected',
    usbModeLabel,
    recoveryModeStatus: !isConnected
      ? 'unavailable'
      : connectionMode === 'recovery'
        ? 'active'
        : usbResult.available || libResult.status.irecoveryAvailable
          ? 'inactive'
          : 'unavailable',
    dfuModeStatus: !isConnected
      ? 'unavailable'
      : connectionMode === 'dfu'
        ? 'active'
        : usbResult.available || libResult.status.irecoveryAvailable
          ? 'inactive'
          : 'unavailable',
    // Strictly never claim jailbroken without direct authorized verification
    jailbreakStatus: 'unverified',
    jailbreakStatusNote: 'Standard USB lockdownd telemetry cannot verify whether a device is jailbroken. Never assume jailbreak state without explicit authorized verification.',
    modelName,
    productType,
    soc: catalogEntry ? catalogEntry.soc : null,
    architecture: catalogEntry ? catalogEntry.arch : rawInfo.CPUArchitecture || null,
    buttonLayout: catalogEntry ? catalogEntry.buttonLayout : null,
    checkm8Vulnerable: catalogEntry ? catalogEntry.checkm8 : null,
    releaseYear: catalogEntry ? catalogEntry.year : null,
    iosVersion,
    buildNumber,
    hardwareModel: rawInfo.HardwareModel || rawRec.MODEL || null,
    productName: rawInfo.ProductName || null,
    activationState: rawInfo.ActivationState || null,
    battery: {
      available: batteryPercent !== null,
      percent: batteryPercent,
      isCharging: batteryIsCharging,
      externalChargeCapable,
    },
    identifiers: {
      redacted: Boolean(redactSensitive),
      udid: formatSensitive(rawUdid),
      serialNumber: formatSensitive(rawSerial),
      ecid: formatSensitive(rawEcid),
    },
    rawMetadataAvailable: Boolean(Object.keys(rawInfo).length > 0 || Object.keys(rawRec).length > 0),
    deviceCount: Math.max(usbResult.devices.length, usbmuxdResult.devices.length, libResult.udids.length),
    backendsUsed: backendsUsed.length > 0 ? backendsUsed : ['none'],
    unavailableReasons,
    diagnostics,
  };

  return device;
}

module.exports = { detectConnectedDevice };
