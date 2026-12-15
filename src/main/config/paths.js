'use strict';

const os = require('os');
const path = require('path');

function getAppDataRoot(overrideDir) {
  if (overrideDir) return path.resolve(overrideDir);
  if (process.env.JB_ASSISTANT_DATA_DIR) {
    return path.resolve(process.env.JB_ASSISTANT_DATA_DIR);
  }
  const home = os.homedir();
  switch (process.platform) {
    case 'win32':
      return path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'iOS Jailbreak Assistant');
    case 'darwin':
      return path.join(home, 'Library', 'Application Support', 'iOS Jailbreak Assistant');
    default:
      return path.join(process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'ios-jailbreak-assistant');
  }
}

function getDefaultDownloadDir() {
  return path.join(os.homedir(), 'Downloads', 'iOS-Jailbreak-Assistant');
}

function getDefaultAppleBackupDirs() {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return [
      {
        label: 'Apple Devices / iTunes (Microsoft Store)',
        path: path.join(home, 'Apple', 'MobileSync', 'Backup'),
      },
      {
        label: 'iTunes (Standalone Desktop)',
        path: path.join(appData, 'Apple Computer', 'MobileSync', 'Backup'),
      },
    ];
  }
  if (process.platform === 'darwin') {
    return [
      {
        label: 'Finder / iTunes MobileSync Backups',
        path: path.join(home, 'Library', 'Application Support', 'MobileSync', 'Backup'),
      },
    ];
  }
  return [
    {
      label: 'Custom / Mounted Backup Folder',
      path: path.join(home, 'MobileSync', 'Backup'),
    },
  ];
}

function getAppPaths(overrideRoot) {
  const dataDir = getAppDataRoot(overrideRoot);
  return {
    dataDir,
    dbPath: path.join(dataDir, 'ios-jb-assistant.sqlite'),
    logsDir: path.join(dataDir, 'logs'),
    logFilePath: path.join(dataDir, 'logs', 'application.jsonl'),
    defaultDownloadDir: getDefaultDownloadDir(),
    defaultBackupDirs: getDefaultAppleBackupDirs(),
  };
}

module.exports = {
  getAppDataRoot,
  getDefaultDownloadDir,
  getDefaultAppleBackupDirs,
  getAppPaths,
};
