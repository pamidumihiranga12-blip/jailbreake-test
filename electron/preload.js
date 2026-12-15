'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Duplicated literal allowlist because sandboxed preload scripts cannot require local modules
const CHANNELS = {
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
};

contextBridge.exposeInMainWorld('jbAssistant', {
  mode: 'electron',
  getAppInfo: () => ipcRenderer.invoke(CHANNELS.APP_GET_INFO),

  device: {
    scan: (opts = {}) => ipcRenderer.invoke(CHANNELS.DEVICE_SCAN, opts),
    history: (limit = 20) => ipcRenderer.invoke(CHANNELS.DEVICE_HISTORY, { limit }),
    exportDiagnostics: (opts = {}) => ipcRenderer.invoke(CHANNELS.DEVICE_EXPORT_DIAGNOSTICS, opts),
  },

  compat: {
    check: (payload) => ipcRenderer.invoke(CHANNELS.COMPAT_CHECK, payload),
    listRules: () => ipcRenderer.invoke(CHANNELS.COMPAT_RULES),
    history: (limit = 25) => ipcRenderer.invoke(CHANNELS.COMPAT_HISTORY, { limit }),
    catalog: () => ipcRenderer.invoke(CHANNELS.COMPAT_CATALOG),
  },

  tools: {
    list: () => ipcRenderer.invoke(CHANNELS.TOOLS_LIST),
    checkUpdates: () => ipcRenderer.invoke(CHANNELS.TOOLS_CHECK_UPDATES),
    checkOneUpdate: (toolId) => ipcRenderer.invoke(CHANNELS.TOOLS_CHECK_ONE_UPDATE, { toolId }),
    verifyLocalFile: (payload) => ipcRenderer.invoke(CHANNELS.TOOLS_VERIFY_LOCAL_FILE, payload),
    downloadOfficial: (toolId) => ipcRenderer.invoke(CHANNELS.TOOLS_DOWNLOAD_OFFICIAL, { toolId }),
    openExternal: (url) => ipcRenderer.invoke(CHANNELS.TOOLS_OPEN_EXTERNAL, { url }),
    onDownloadProgress: (callback) => {
      if (typeof callback !== 'function') return () => {};
      const handler = (_event, data) => callback(data);
      ipcRenderer.on(CHANNELS.TOOLS_DOWNLOAD_PROGRESS, handler);
      return () => ipcRenderer.removeListener(CHANNELS.TOOLS_DOWNLOAD_PROGRESS, handler);
    },
  },

  backup: {
    getChecklist: () => ipcRenderer.invoke(CHANNELS.BACKUP_GET_CHECKLIST),
    setChecklistItem: (itemId, completed) =>
      ipcRenderer.invoke(CHANNELS.BACKUP_SET_CHECKLIST_ITEM, { itemId, completed }),
    resetChecklist: () => ipcRenderer.invoke(CHANNELS.BACKUP_RESET_CHECKLIST),
    listDefaultDirs: () => ipcRenderer.invoke(CHANNELS.BACKUP_LIST_DEFAULT_DIRS),
    inspectDir: (dirPath) => ipcRenderer.invoke(CHANNELS.BACKUP_INSPECT_DIR, { dirPath }),
  },

  logs: {
    query: (filters = {}) => ipcRenderer.invoke(CHANNELS.LOGS_QUERY, filters),
    export: (format, filters = {}) => ipcRenderer.invoke(CHANNELS.LOGS_EXPORT, { format, filters }),
    clear: () => ipcRenderer.invoke(CHANNELS.LOGS_CLEAR),
  },

  settings: {
    get: () => ipcRenderer.invoke(CHANNELS.SETTINGS_GET),
    update: (updates) => ipcRenderer.invoke(CHANNELS.SETTINGS_UPDATE, { updates }),
    getDbStats: () => ipcRenderer.invoke(CHANNELS.SETTINGS_DB_STATS),
    resetDb: () => ipcRenderer.invoke(CHANNELS.SETTINGS_RESET_DB),
  },

  dialog: {
    selectFile: (opts = {}) => ipcRenderer.invoke(CHANNELS.DIALOG_SELECT_FILE, opts),
    selectDir: (opts = {}) => ipcRenderer.invoke(CHANNELS.DIALOG_SELECT_DIR, opts),
  },
});
