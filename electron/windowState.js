'use strict';

const fs = require('fs');
const path = require('path');

function loadWindowState(dataDir) {
  const filePath = path.join(dataDir, 'window-state.json');
  const defaults = { width: 1340, height: 860, minWidth: 1080, minHeight: 700 };
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && Number.isFinite(parsed.width) && Number.isFinite(parsed.height)) {
        return {
          ...defaults,
          width: Math.max(defaults.minWidth, Math.round(parsed.width)),
          height: Math.max(defaults.minHeight, Math.round(parsed.height)),
          x: Number.isFinite(parsed.x) ? Math.round(parsed.x) : undefined,
          y: Number.isFinite(parsed.y) ? Math.round(parsed.y) : undefined,
          isMaximized: Boolean(parsed.isMaximized),
        };
      }
    }
  } catch {
    // ignore corrupt state file
  }
  return defaults;
}

function saveWindowState(dataDir, win) {
  if (!win || win.isDestroyed()) return;
  const filePath = path.join(dataDir, 'window-state.json');
  try {
    const bounds = win.getBounds();
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(
      filePath,
      JSON.stringify({
        width: bounds.width,
        height: bounds.height,
        x: bounds.x,
        y: bounds.y,
        isMaximized: win.isMaximized(),
      }),
      'utf8'
    );
  } catch {
    // ignore write failure
  }
}

module.exports = { loadWindowState, saveWindowState };
