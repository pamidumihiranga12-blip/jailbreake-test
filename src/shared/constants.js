'use strict';

const APP_INFO = {
  name: 'iOS Jailbreak Assistant',
  version: '1.0.0',
  description: 'Authorized iOS device diagnostics, verified jailbreak compatibility checker, trusted tool hash verifier, and backup/recovery guide.',
  dataSchemaVersion: 1,
  lastCatalogVerification: '2026-12-15',
  targetOs: 'Windows 10 / Windows 11 (x64 & ARM64)',
};

const APPLE_USB_VENDOR_ID = '05AC';

// Verified Apple USB Product IDs for mobile device modes
const APPLE_USB_MODES = {
  // Normal mode (lockdownd / AFC / PTP / MUX)
  '12A8': { mode: 'normal', label: 'Normal Mode (iPhone)' },
  '12AB': { mode: 'normal', label: 'Normal Mode (iPad)' },
  '12AA': { mode: 'normal', label: 'Normal Mode (iPod touch)' },
  '12AC': { mode: 'normal', label: 'Normal Mode (iOS USB-C / Composite)' },
  '1297': { mode: 'normal', label: 'Normal Mode (iPhone 4)' },
  '1294': { mode: 'normal', label: 'Normal Mode (iPhone 3GS)' },
  '12A0': { mode: 'normal', label: 'Normal Mode (iPhone 4S)' },
  '12A2': { mode: 'normal', label: 'Normal Mode (iPad 2)' },
  '12A4': { mode: 'normal', label: 'Normal Mode (iPad 3)' },
  '12A6': { mode: 'normal', label: 'Normal Mode (iPad 3 LTE)' },
  // Recovery mode (iBoot)
  '1281': { mode: 'recovery', label: 'Recovery Mode (iBoot)' },
  '1280': { mode: 'recovery', label: 'Recovery Mode (iBoot Legacy)' },
  '1282': { mode: 'recovery', label: 'Recovery Mode (WTF / iBoot)' },
  '1283': { mode: 'recovery', label: 'Recovery Mode (iBoot Alt)' },
  // DFU mode (SecureROM)
  '1227': { mode: 'dfu', label: 'DFU Mode (SecureROM)' },
  '1222': { mode: 'dfu', label: 'DFU Mode (WTF / Legacy)' },
  '1226': { mode: 'dfu', label: 'DFU Mode (Legacy)' },
};

// Strict HTTPS allowlist for opening official external links
const ALLOWED_EXTERNAL_DOMAINS = [
  'github.com',
  'docs.github.com',
  'ios.cfw.guide',
  'ellekit.space',
  'palera.in',
  'theapplewiki.com',
  'appledb.dev',
  'support.apple.com',
  'libimobiledevice.org',
  'coolstar.org',
  'unc0ver.dev',
  'checkra.in',
  'sideloadly.io',
  'nathan4s.lol',
  'jbme.h4ck.kr',
  'totally-not.spyware.lol',
];

// Strict HTTPS allowlist for downloading verified release artifacts directly
const ALLOWED_DOWNLOAD_HOSTS = [
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
];

const ALLOWED_GITHUB_API_REPOS = [
  'opa334/Dopamine',
  'opa334/TrollStore',
  'palera1n/palera1n',
  'palera1n/palen1x',
  'staturnzz/amethyst',
  'Odyssey-Team/Taurine',
  'Odyssey-Team/Odyssey',
  'alfiecg24/TrollInstallerX',
  'JJTech0130/TrollRestore',
  'claration/impactor',
  'verygenericname/nathanlr',
];

const IPC_CHANNELS = {
  APP_GET_INFO: 'app:getInfo',
  DEVICE_SCAN: 'device:scan',
  DEVICE_HISTORY: 'device:history',
  DEVICE_EXPORT_DIAGNOSTICS: 'device:exportDiagnostics',
  COMPAT_CHECK: 'compat:check',
  COMPAT_RULES: 'compat:rules',
  COMPAT_HISTORY: 'compat:history',
  COMPAT_CATALOG: 'compat:catalog',
  TOOLS_LIST: 'tools:list',
  TOOLS_CHECK_UPDATES: 'tools:checkUpdates',
  TOOLS_CHECK_ONE_UPDATE: 'tools:checkOneUpdate',
  TOOLS_VERIFY_LOCAL_FILE: 'tools:verifyLocalFile',
  TOOLS_DOWNLOAD_OFFICIAL: 'tools:downloadOfficial',
  TOOLS_OPEN_EXTERNAL: 'tools:openExternal',
  TOOLS_DOWNLOAD_PROGRESS: 'tools:downloadProgress',
  BACKUP_GET_CHECKLIST: 'backup:getChecklist',
  BACKUP_SET_CHECKLIST_ITEM: 'backup:setChecklistItem',
  BACKUP_RESET_CHECKLIST: 'backup:resetChecklist',
  BACKUP_INSPECT_DIR: 'backup:inspectDir',
  BACKUP_LIST_DEFAULT_DIRS: 'backup:listDefaultDirs',
  LOGS_QUERY: 'logs:query',
  LOGS_EXPORT: 'logs:export',
  LOGS_CLEAR: 'logs:clear',
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_DB_STATS: 'settings:dbStats',
  SETTINGS_RESET_DB: 'settings:resetDb',
  DIALOG_SELECT_FILE: 'dialog:selectFile',
  DIALOG_SELECT_DIR: 'dialog:selectDir',
  DIALOG_SAVE_FILE: 'dialog:saveFile',
};

const SENSITIVE_DEVICE_KEYS = [
  'UniqueDeviceID',
  'SerialNumber',
  'InternationalMobileEquipmentIdentity',
  'InternationalMobileEquipmentIdentity2',
  'MobileEquipmentIdentifier',
  'UniqueChipID',
  'WiFiAddress',
  'BluetoothAddress',
  'EthernetAddress',
  'PhoneNumber',
  'IntegratedCircuitCardIdentity',
  'InternationalMobileSubscriberIdentity',
  'DeviceName',
];

const SECURITY_RESTRICTIONS = [
  'No iPhone passcode bypass or brute-force functionality.',
  'No iCloud Activation Lock bypass or account circumvention.',
  'No MDM (Mobile Device Management) or enterprise ownership bypass.',
  'No unauthorized extraction of another person\'s private data, messages, photos, or credentials.',
  'No fabricated compatibility data or unverified claims that a device is jailbroken.',
  'No execution of downloaded binaries or inclusion of custom exploit payloads.',
];

module.exports = {
  APP_INFO,
  APPLE_USB_VENDOR_ID,
  APPLE_USB_MODES,
  ALLOWED_EXTERNAL_DOMAINS,
  ALLOWED_DOWNLOAD_HOSTS,
  ALLOWED_GITHUB_API_REPOS,
  IPC_CHANNELS,
  SENSITIVE_DEVICE_KEYS,
  SECURITY_RESTRICTIONS,
};
