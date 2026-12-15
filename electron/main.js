'use strict';

const path = require('path');
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const { bootstrapBackend } = require('../src/main/bootstrap');
const { registerIpcHandlers } = require('../src/main/ipc/registerHandlers');
const { loadWindowState, saveWindowState } = require('./windowState');
const { assertSafeExternalUrl } = require('../src/main/services/securityGuard');

const isDev = process.env.NODE_ENV === 'development';
let mainWindow = null;
let backend = null;

function createMainWindow() {
  const winState = loadWindowState(backend.paths.dataDir);

  mainWindow = new BrowserWindow({
    width: winState.width,
    height: winState.height,
    minWidth: winState.minWidth,
    minHeight: winState.minHeight,
    x: winState.x,
    y: winState.y,
    backgroundColor: '#090C11',
    title: 'iOS Jailbreak Assistant',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
    },
  });

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  // Block unexpected navigations and popups; permit only allowlisted HTTPS external links
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const safe = assertSafeExternalUrl(url);
      shell.openExternal(safe);
    } catch (err) {
      backend.logger.warn('security', `Blocked popup navigation: ${err.message}`);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const devOrigin = 'http://127.0.0.1:5173';
    if (isDev && targetUrl.startsWith(devOrigin)) return;
    if (targetUrl.startsWith('file://')) return;
    event.preventDefault();
    backend.logger.warn('security', `Blocked in-app navigation to ${targetUrl}`);
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', () => {
    saveWindowState(backend.paths.dataDir, mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  Menu.setApplicationMenu(null);

  if (isDev) {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

async function start() {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return;
  }

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  await app.whenReady();

  try {
    backend = await bootstrapBackend();
  } catch (err) {
    dialog.showErrorBox(
      'Database Initialization Failed',
      `iOS Jailbreak Assistant could not initialize SQLite storage.\n\n${err.message}`
    );
    app.quit();
    return;
  }

  registerIpcHandlers({
    ipcMain,
    dialog,
    shell,
    getMainWindow: () => mainWindow,
    backend,
  });

  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
}

app.on('before-quit', () => {
  if (backend && backend.db) {
    try {
      backend.logger.info('app', 'Application shutting down cleanly.');
      backend.db.close();
    } catch {
      // ignore close errors
    }
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

start();
