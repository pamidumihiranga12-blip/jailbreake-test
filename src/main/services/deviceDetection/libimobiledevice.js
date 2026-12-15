'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { parseKeyValueOutput } = require('./plistCodec');

function resolveBinary(name, customDir) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  if (customDir && typeof customDir === 'string' && customDir.trim()) {
    const candidate = path.join(customDir.trim(), exe);
    if (fs.existsSync(candidate)) return candidate;
  }
  return exe;
}

function execSafe(binPath, args, timeoutMs = 4500) {
  return new Promise((resolve) => {
    execFile(
      binPath,
      args,
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          resolve({
            ok: false,
            notFound: err.code === 'ENOENT',
            stdout: String(stdout || ''),
            stderr: String(stderr || err.message),
          });
          return;
        }
        resolve({
          ok: true,
          notFound: false,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
        });
      }
    );
  });
}

async function probeLibimobiledevice(customDir = '') {
  const ideviceIdBin = resolveBinary('idevice_id', customDir);
  const ideviceInfoBin = resolveBinary('ideviceinfo', customDir);
  const irecoveryBin = resolveBinary('irecovery', customDir);

  const idCheck = await execSafe(ideviceIdBin, ['-l'], 4000);
  const irecCheck = await execSafe(irecoveryBin, ['-q'], 3500);

  const status = {
    ideviceIdAvailable: !idCheck.notFound,
    ideviceInfoAvailable: false,
    irecoveryAvailable: !irecCheck.notFound,
    customDirUsed: Boolean(customDir && customDir.trim()),
  };

  // Probe Recovery / DFU details via irecovery if installed
  let recoveryInfo = null;
  if (!irecCheck.notFound && irecCheck.ok && irecCheck.stdout.trim()) {
    const kv = parseKeyValueOutput(irecCheck.stdout);
    if (Object.keys(kv).length > 0) {
      recoveryInfo = kv;
    }
  }

  // Probe connected UDIDs in Normal mode
  let udids = [];
  let deviceInfo = null;
  let batteryInfo = null;
  let ideviceError = null;

  if (!idCheck.notFound) {
    if (idCheck.ok) {
      udids = idCheck.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => /^[0-9a-fA-F-]{20,50}$/.test(line));
    } else {
      ideviceError = idCheck.stderr.trim() || 'idevice_id returned an error.';
    }

    const infoVersionCheck = await execSafe(ideviceInfoBin, ['-h'], 2500);
    status.ideviceInfoAvailable = !infoVersionCheck.notFound;

    if (status.ideviceInfoAvailable && udids.length > 0) {
      const targetUdid = udids[0];
      const infoRes = await execSafe(ideviceInfoBin, ['-u', targetUdid], 5000);
      if (infoRes.ok) {
        deviceInfo = parseKeyValueOutput(infoRes.stdout);
      } else {
        ideviceError = infoRes.stderr.trim() || 'Unable to query lockdownd. Unlock the iPhone and tap Trust This Computer.';
      }

      const battRes = await execSafe(ideviceInfoBin, ['-u', targetUdid, '-q', 'com.apple.mobile.battery'], 4000);
      if (battRes.ok && battRes.stdout.trim()) {
        batteryInfo = parseKeyValueOutput(battRes.stdout);
      }
    }
  }

  return {
    status,
    udids,
    deviceInfo,
    batteryInfo,
    recoveryInfo,
    error: ideviceError,
  };
}

module.exports = {
  probeLibimobiledevice,
};
