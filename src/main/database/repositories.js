'use strict';

const { BACKUP_CHECKLIST_ITEMS } = require('./seedData');

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function hydrateTool(row) {
  if (!row) return null;
  return {
    ...row,
    is_prerelease: Boolean(row.is_prerelease),
    install_steps: safeJsonParse(row.install_steps_json, []),
    limitations: safeJsonParse(row.limitations_json, []),
  };
}

function hydrateRule(row) {
  if (!row) return null;
  return {
    ...row,
    recommended: Boolean(row.recommended),
    limitations: safeJsonParse(row.limitations_json, []),
    prep_steps: safeJsonParse(row.prep_steps_json, []),
  };
}

function createRepositories(db) {
  return {
    settings: {
      getAll() {
        const rows = db.all('SELECT key, value_json, updated_at FROM settings');
        const result = {};
        for (const row of rows) {
          result[row.key] = safeJsonParse(row.value_json, null);
        }
        return result;
      },
      set(key, value) {
        db.run(
          'INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)',
          [key, JSON.stringify(value), new Date().toISOString()]
        );
      },
      setMany(entries) {
        const now = new Date().toISOString();
        db.transaction(() => {
          for (const [key, value] of Object.entries(entries)) {
            db.run(
              'INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)',
              [key, JSON.stringify(value), now]
            );
          }
        });
      },
    },

    tools: {
      list() {
        return db
          .all('SELECT * FROM tools ORDER BY CASE status WHEN \'active\' THEN 0 WHEN \'superseded\' THEN 1 ELSE 2 END, category ASC, name ASC')
          .map(hydrateTool);
      },
      getById(id) {
        return hydrateTool(db.get('SELECT * FROM tools WHERE id = ?', [id]));
      },
      updateRemoteInfo(id, info) {
        db.run(
          `UPDATE tools SET
            last_checked_at = ?,
            remote_latest_version = ?,
            remote_release_url = ?,
            remote_published_at = ?,
            remote_check_status = ?
           WHERE id = ?`,
          [
            info.checkedAt,
            info.remoteVersion || null,
            info.releaseUrl || null,
            info.publishedAt || null,
            info.status,
            id,
          ]
        );
      },
    },

    compat: {
      listAllRules() {
        return db
          .all('SELECT * FROM compatibility_rules ORDER BY soc_group ASC, ios_min ASC')
          .map(hydrateRule);
      },
      listRulesBySocGroup(socGroup) {
        return db
          .all('SELECT * FROM compatibility_rules WHERE soc_group = ? ORDER BY recommended DESC, ios_min DESC', [socGroup])
          .map(hydrateRule);
      },
      recordCheck(entry) {
        db.run(
          `INSERT INTO compat_history (
            checked_at, product_type, model_name, soc, ios_version, build_number,
            overall_status, matched_count, matched_tools_json, source_snapshot
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            entry.checkedAt,
            entry.productType,
            entry.modelName || null,
            entry.soc || null,
            entry.iosVersion,
            entry.buildNumber || null,
            entry.overallStatus,
            entry.matchedCount,
            JSON.stringify(entry.matchedTools || []),
            entry.sourceSnapshot || '',
          ]
        );
      },
      listHistory(limit = 25) {
        return db
          .all('SELECT * FROM compat_history ORDER BY id DESC LIMIT ?', [Math.min(Math.max(Number(limit) || 25, 1), 200)])
          .map((row) => ({
            ...row,
            matched_tools: safeJsonParse(row.matched_tools_json, []),
          }));
      },
    },

    devices: {
      recordDetection(entry) {
        db.run(
          `INSERT INTO device_history (
            detected_at, model_name, product_type, soc, ios_version, build_number,
            connection_mode, backend_used, battery_percent, battery_charging, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            entry.detectedAt,
            entry.modelName || null,
            entry.productType || null,
            entry.soc || null,
            entry.iosVersion || null,
            entry.buildNumber || null,
            entry.connectionMode,
            entry.backendUsed,
            entry.batteryPercent !== null && entry.batteryPercent !== undefined ? entry.batteryPercent : null,
            entry.batteryCharging === null || entry.batteryCharging === undefined ? null : (entry.batteryCharging ? 1 : 0),
            entry.notes || null,
          ]
        );
      },
      listHistory(limit = 20) {
        return db
          .all('SELECT * FROM device_history ORDER BY id DESC LIMIT ?', [Math.min(Math.max(Number(limit) || 20, 1), 100)])
          .map((r) => ({
            ...r,
            battery_charging: r.battery_charging === null ? null : Boolean(r.battery_charging),
          }));
      },
    },

    checklist: {
      getAll() {
        const rows = db.all('SELECT item_id, completed, updated_at FROM checklist_state');
        const map = new Map(rows.map((r) => [r.item_id, r]));
        return BACKUP_CHECKLIST_ITEMS.map((item) => {
          const state = map.get(item.id);
          return {
            ...item,
            completed: state ? Boolean(state.completed) : false,
            updatedAt: state ? state.updated_at : null,
          };
        });
      },
      setItem(itemId, completed) {
        const validIds = new Set(BACKUP_CHECKLIST_ITEMS.map((i) => i.id));
        if (!validIds.has(itemId)) {
          throw new Error(`Unknown checklist item ID: ${itemId}`);
        }
        db.run(
          'INSERT OR REPLACE INTO checklist_state (item_id, completed, updated_at) VALUES (?, ?, ?)',
          [itemId, completed ? 1 : 0, new Date().toISOString()]
        );
      },
      resetAll() {
        db.run('UPDATE checklist_state SET completed = 0, updated_at = NULL');
      },
    },

    verifiedFiles: {
      record(entry) {
        db.run(
          `INSERT INTO verified_files (
            verified_at, tool_id, file_name, file_path_redacted, file_size,
            algorithm, computed_hash, expected_hash, match_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            entry.verifiedAt,
            entry.toolId || null,
            entry.fileName,
            entry.filePathRedacted,
            entry.fileSize,
            entry.algorithm,
            entry.computedHash,
            entry.expectedHash || null,
            entry.matchStatus,
          ]
        );
      },
      listRecent(limit = 20) {
        return db.all('SELECT * FROM verified_files ORDER BY id DESC LIMIT ?', [limit]);
      },
    },

    logs: {
      insert(entry) {
        db.run(
          'INSERT INTO logs (timestamp, level, module, message, context_json) VALUES (?, ?, ?, ?, ?)',
          [
            entry.timestamp,
            entry.level,
            entry.module,
            entry.message,
            entry.context ? JSON.stringify(entry.context) : null,
          ]
        );
      },
      query({ level, module, search, limit = 200 } = {}) {
        const where = [];
        const params = [];
        if (level && level !== 'all') {
          where.push('level = ?');
          params.push(String(level).toLowerCase());
        }
        if (module && module !== 'all') {
          where.push('module = ?');
          params.push(String(module));
        }
        if (search && String(search).trim()) {
          where.push('(message LIKE ? OR context_json LIKE ? OR module LIKE ?)');
          const pattern = `%${String(search).trim()}%`;
          params.push(pattern, pattern, pattern);
        }
        const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
        const capped = Math.min(Math.max(Number(limit) || 200, 1), 1000);
        params.push(capped);
        return db
          .all(`SELECT * FROM logs ${clause} ORDER BY id DESC LIMIT ?`, params)
          .map((row) => ({
            ...row,
            context: safeJsonParse(row.context_json, null),
          }));
      },
      listModules() {
        return db.all('SELECT DISTINCT module FROM logs ORDER BY module ASC').map((r) => r.module);
      },
      clear() {
        db.run('DELETE FROM logs');
      },
      pruneOlderThan(days) {
        const cutoff = new Date(Date.now() - Math.max(1, Number(days) || 30) * 86400000).toISOString();
        return db.run('DELETE FROM logs WHERE timestamp < ?', [cutoff]);
      },
    },
  };
}

module.exports = { createRepositories };
