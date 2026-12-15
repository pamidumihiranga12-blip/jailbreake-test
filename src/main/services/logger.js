'use strict';

const fs = require('fs');
const path = require('path');
const { redactSensitiveObject } = require('./securityGuard');

const LEVELS = ['debug', 'info', 'warn', 'error'];

class StructuredLogger {
  constructor(logsRepo, logFilePath) {
    this.logsRepo = logsRepo;
    this.logFilePath = logFilePath;
    this.maxFileSizeBytes = 5 * 1024 * 1024; // 5 MB rotation
  }

  _writeFile(entry) {
    if (!this.logFilePath) return;
    try {
      const dir = path.dirname(this.logFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (fs.existsSync(this.logFilePath)) {
        const size = fs.statSync(this.logFilePath).size;
        if (size > this.maxFileSizeBytes) {
          const rotated = `${this.logFilePath}.1`;
          if (fs.existsSync(rotated)) fs.unlinkSync(rotated);
          fs.renameSync(this.logFilePath, rotated);
        }
      }
      fs.appendFileSync(this.logFilePath, `${JSON.stringify(entry)}\n`, 'utf8');
    } catch {
      // Never crash app on file logging failure
    }
  }

  log(level, moduleName, message, context = null) {
    const normalizedLevel = LEVELS.includes(level) ? level : 'info';
    const entry = {
      timestamp: new Date().toISOString(),
      level: normalizedLevel,
      module: String(moduleName || 'app').slice(0, 64),
      message: String(redactSensitiveObject(String(message || ''))).slice(0, 2000),
      context: context ? redactSensitiveObject(context) : null,
    };

    try {
      if (this.logsRepo) {
        this.logsRepo.insert(entry);
      }
    } catch {
      // Fallback safely if DB is closing
    }

    this._writeFile(entry);
    return entry;
  }

  debug(mod, msg, ctx) { return this.log('debug', mod, msg, ctx); }
  info(mod, msg, ctx) { return this.log('info', mod, msg, ctx); }
  warn(mod, msg, ctx) { return this.log('warn', mod, msg, ctx); }
  error(mod, msg, ctx) { return this.log('error', mod, msg, ctx); }

  exportAsJson(queryOpts) {
    const entries = this.logsRepo.query(queryOpts);
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        application: 'iOS Jailbreak Assistant',
        count: entries.length,
        entries,
      },
      null,
      2
    );
  }

  exportAsCsv(queryOpts) {
    const entries = this.logsRepo.query(queryOpts);
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = ['timestamp,level,module,message,context'];
    for (const e of entries) {
      lines.push(
        [e.timestamp, e.level, e.module, e.message, e.context ? JSON.stringify(e.context) : '']
          .map(esc)
          .join(',')
      );
    }
    return lines.join('\n');
  }
}

module.exports = { StructuredLogger };
