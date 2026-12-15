'use strict';

const { execFile } = require('child_process');
const { APPLE_USB_VENDOR_ID, APPLE_USB_MODES } = require('../../../shared/constants');

function runExecFile(bin, args, timeoutMs = 4000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        resolve({ ok: false, stdout: '', stderr: String(stderr || err.message), code: err.code });
        return;
      }
      resolve({ ok: true, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

/**
 * Parse Windows PnP InstanceId strings such as:
 * "USB\VID_05AC&PID_1227\CPID:8015_CPRV:11_..."
 */
function parseAppleUsbIdsFromText(text) {
  const matches = [];
  const seen = new Set();

  // Windows format: VID_05AC&PID_1227
  const winRegex = new RegExp(`VID_${APPLE_USB_VENDOR_ID}&PID_([0-9A-F]{4})`, 'gi');
  let m;
  while ((m = winRegex.exec(text)) !== null) {
    const pid = m[1].toUpperCase();
    const info = APPLE_USB_MODES[pid];
    if (info && !seen.has(pid)) {
      seen.add(pid);
      matches.push({ vendorId: APPLE_USB_VENDOR_ID, productId: pid, ...info });
    }
  }

  // Linux lsusb format: ID 05ac:12a8
  const unixRegex = /ID\s+05ac:([0-9a-f]{4})\b/gi;
  while ((m = unixRegex.exec(text)) !== null) {
    const pid = m[1].toUpperCase();
    const info = APPLE_USB_MODES[pid];
    if (info && !seen.has(pid)) {
      seen.add(pid);
      matches.push({ vendorId: APPLE_USB_VENDOR_ID, productId: pid, ...info });
    }
  }

  return matches;
}

/**
 * Probe OS USB stack for Apple mobile devices in Normal, Recovery, or DFU mode.
 * Uses only built-in OS tools with fixed argument arrays (no shell injection).
 */
async function probeUsbAppleDevices() {
  if (process.platform === 'win32') {
    const psScript =
      'Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -match "VID_05AC" } | Select-Object -Property Status,Class,FriendlyName,InstanceId | ConvertTo-Json -Compress';
    const res = await runExecFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      6000
    );
    if (!res.ok) {
      return {
        available: false,
        method: 'Windows PnP (PowerShell Get-PnpDevice)',
        devices: [],
        error: res.stderr.trim() || 'Unable to query Windows PnP USB devices.',
      };
    }
    const raw = res.stdout.trim();
    if (!raw) {
      return { available: true, method: 'Windows PnP (PowerShell Get-PnpDevice)', devices: [], error: null };
    }
    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const devices = [];
      for (const item of list) {
        const instanceId = String(item.InstanceId || '');
        const found = parseAppleUsbIdsFromText(instanceId);
        for (const f of found) {
          devices.push({
            ...f,
            friendlyName: item.FriendlyName || f.label,
            pnpStatus: item.Status || 'OK',
            source: 'Windows USB PnP',
          });
        }
      }
      return { available: true, method: 'Windows PnP (PowerShell Get-PnpDevice)', devices, error: null };
    } catch {
      const fallbackFound = parseAppleUsbIdsFromText(raw);
      return {
        available: true,
        method: 'Windows PnP (PowerShell Get-PnpDevice)',
        devices: fallbackFound.map((f) => ({ ...f, friendlyName: f.label, source: 'Windows USB PnP' })),
        error: null,
      };
    }
  }

  if (process.platform === 'linux') {
    const res = await runExecFile('lsusb', [], 4000);
    if (!res.ok) {
      return {
        available: false,
        method: 'Linux lsusb',
        devices: [],
        error: 'lsusb utility not available in this environment.',
      };
    }
    const devices = parseAppleUsbIdsFromText(res.stdout).map((f) => ({
      ...f,
      friendlyName: f.label,
      source: 'Linux lsusb',
    }));
    return { available: true, method: 'Linux lsusb', devices, error: null };
  }

  if (process.platform === 'darwin') {
    const res = await runExecFile('ioreg', ['-p', 'IOUSB', '-w0', '-l'], 4000);
    return {
      available: res.ok,
      method: 'macOS ioreg IOUSB',
      devices: [],
      error: res.ok ? null : 'ioreg query failed.',
    };
  }

  return { available: false, method: 'Unsupported platform', devices: [], error: `Unsupported OS: ${process.platform}` };
}

module.exports = {
  parseAppleUsbIdsFromText,
  probeUsbAppleDevices,
};
