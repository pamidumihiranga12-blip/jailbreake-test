'use strict';

const fs = require('fs');
const path = require('path');
const { getAppPaths } = require('./config/paths');
const { SqliteDatabase } = require('./database/sqliteDatabase');
const { createRepositories } = require('./database/repositories');
const { StructuredLogger } = require('./services/logger');
const { createToolManager } = require('./services/toolManager');

async function bootstrapBackend({ dataDirOverride } = {}) {
  const paths = getAppPaths(dataDirOverride);
  if (!fs.existsSync(paths.dataDir)) {
    fs.mkdirSync(paths.dataDir, { recursive: true });
  }
  if (!fs.existsSync(paths.logsDir)) {
    fs.mkdirSync(paths.logsDir, { recursive: true });
  }

  const db = new SqliteDatabase(paths.dbPath);
  await db.init();
  const repos = createRepositories(db);
  const logger = new StructuredLogger(repos.logs, paths.logFilePath);

  const settings = repos.settings.getAll();
  const pruned = repos.logs.pruneOlderThan(settings.logRetentionDays || 30);
  if (pruned && pruned.changes > 0) {
    logger.info('database', `Pruned ${pruned.changes} expired log entry/entries.`);
  }

  const toolManager = createToolManager({
    repos,
    logger,
    defaultDownloadDir: paths.defaultDownloadDir,
  });

  logger.info('app', 'Backend initialized with SQLite persistence.', {
    platform: process.platform,
    arch: process.arch,
    dbFile: path.basename(paths.dbPath),
  });

  return {
    paths,
    db,
    repos,
    logger,
    toolManager,
  };
}

module.exports = { bootstrapBackend };
