'use strict';

const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { SCHEMA_SQL } = require('./schema');
const {
  VERIFIED_DATE,
  DEFAULT_SETTINGS,
  BACKUP_CHECKLIST_ITEMS,
  SEED_TOOLS,
  SEED_COMPAT_RULES,
} = require('./seedData');

function resolveSqlWasmPath() {
  const candidates = [
    // Packaged Electron (asarUnpack)
    path.join(__dirname, '..', '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm').replace('app.asar', 'app.asar.unpacked'),
    // Vercel serverless / cwd-relative
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    // Direct Node / dev
    require.resolve('sql.js/dist/sql-wasm.wasm'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

class SqliteDatabase {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.db = null;
    this.SQL = null;
    this.isMemory = dbPath === ':memory:';
  }

  async init() {
    const wasmPath = resolveSqlWasmPath();
    this.SQL = await initSqlJs({
      locateFile: () => wasmPath || require.resolve('sql.js/dist/sql-wasm.wasm'),
    });

    if (!this.isMemory && fs.existsSync(this.dbPath)) {
      const buffer = fs.readFileSync(this.dbPath);
      this.db = new this.SQL.Database(buffer);
    } else {
      this.db = new this.SQL.Database();
    }

    this.db.run('PRAGMA foreign_keys = ON;');
    this.db.run(SCHEMA_SQL);
    this._seedIfNeeded();
    this.persist();
    return this;
  }

  _seedIfNeeded() {
    const now = new Date().toISOString();

    // Schema meta
    const existingVer = this.get('SELECT value FROM schema_meta WHERE key = ?', ['data_seed_version']);
    const targetSeedVersion = '2026-12-15.1';

    if (!existingVer || existingVer.value !== targetSeedVersion) {
      this.transaction(() => {
        const upsertTool = `
          INSERT INTO tools (
            id, name, category, type, developer, description, supported_soc_groups,
            supported_ios_summary, supported_platforms, latest_version, latest_release_date,
            is_prerelease, github_repo, official_url, docs_url, release_url,
            primary_asset_name, primary_asset_url, primary_asset_size,
            primary_asset_sha256, primary_asset_sha1, hash_source, package_managers,
            install_steps_json, limitations_json, status, verified_at
          ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
          )
          ON CONFLICT(id) DO UPDATE SET
            name=excluded.name, category=excluded.category, type=excluded.type,
            developer=excluded.developer, description=excluded.description,
            supported_soc_groups=excluded.supported_soc_groups,
            supported_ios_summary=excluded.supported_ios_summary,
            supported_platforms=excluded.supported_platforms,
            latest_version=excluded.latest_version,
            latest_release_date=excluded.latest_release_date,
            is_prerelease=excluded.is_prerelease,
            github_repo=excluded.github_repo,
            official_url=excluded.official_url, docs_url=excluded.docs_url,
            release_url=excluded.release_url,
            primary_asset_name=excluded.primary_asset_name,
            primary_asset_url=excluded.primary_asset_url,
            primary_asset_size=excluded.primary_asset_size,
            primary_asset_sha256=excluded.primary_asset_sha256,
            primary_asset_sha1=excluded.primary_asset_sha1,
            hash_source=excluded.hash_source,
            package_managers=excluded.package_managers,
            install_steps_json=excluded.install_steps_json,
            limitations_json=excluded.limitations_json,
            status=excluded.status, verified_at=excluded.verified_at
        `;
        for (const t of SEED_TOOLS) {
          this.db.run(upsertTool, [
            t.id, t.name, t.category, t.type, t.developer, t.description,
            t.supported_soc_groups, t.supported_ios_summary, t.supported_platforms,
            t.latest_version, t.latest_release_date, t.is_prerelease, t.github_repo,
            t.official_url, t.docs_url, t.release_url, t.primary_asset_name,
            t.primary_asset_url, t.primary_asset_size, t.primary_asset_sha256,
            t.primary_asset_sha1, t.hash_source, t.package_managers,
            t.install_steps_json, t.limitations_json, t.status, t.verified_at,
          ]);
        }

        this.db.run('DELETE FROM compatibility_rules;');
        const insertRule = `
          INSERT INTO compatibility_rules (
            id, soc_group, ios_min, ios_max, build_constraint, support_level,
            tool_id, method_name, architecture_note, recommended, summary,
            limitations_json, prep_steps_json, source_name, source_url, verified_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        for (const r of SEED_COMPAT_RULES) {
          this.db.run(insertRule, [
            r.id, r.soc_group, r.ios_min, r.ios_max, r.build_constraint,
            r.support_level, r.tool_id, r.method_name, r.architecture_note,
            r.recommended, r.summary, r.limitations_json, r.prep_steps_json,
            r.source_name, r.source_url, r.verified_at,
          ]);
        }

        this.db.run(
          'INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)',
          ['data_seed_version', targetSeedVersion]
        );
        this.db.run(
          'INSERT OR REPLACE INTO schema_meta (key, value) VALUES (?, ?)',
          ['catalog_verified_at', VERIFIED_DATE]
        );
      });
    }

    // Ensure default settings exist without overwriting user edits
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      this.db.run(
        'INSERT OR IGNORE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)',
        [key, JSON.stringify(value), now]
      );
    }

    // Ensure checklist items exist without overwriting completion
    for (const item of BACKUP_CHECKLIST_ITEMS) {
      this.db.run(
        'INSERT OR IGNORE INTO checklist_state (item_id, completed, updated_at) VALUES (?, 0, NULL)',
        [item.id]
      );
    }
  }

  run(sql, params = [], autoPersist = true) {
    this.db.run(sql, params);
    const changes = this.db.getRowsModified();
    if (autoPersist) this.persist();
    return { changes };
  }

  get(sql, params = []) {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(params);
      if (stmt.step()) {
        return stmt.getAsObject();
      }
      return null;
    } finally {
      stmt.free();
    }
  }

  all(sql, params = []) {
    const stmt = this.db.prepare(sql);
    const rows = [];
    try {
      stmt.bind(params);
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  transaction(fn) {
    this.db.run('BEGIN TRANSACTION;');
    try {
      const result = fn();
      this.db.run('COMMIT;');
      this.persist();
      return result;
    } catch (err) {
      try {
        this.db.run('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  persist() {
    if (this.isMemory || !this.db) return;
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = this.db.export();
    const buffer = Buffer.from(data);
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, this.dbPath);
  }

  getStats() {
    const tables = [
      'tools',
      'compatibility_rules',
      'device_history',
      'compat_history',
      'verified_files',
      'logs',
    ];
    const counts = {};
    for (const table of tables) {
      const row = this.get(`SELECT COUNT(*) as count FROM ${table}`);
      counts[table] = row ? Number(row.count) : 0;
    }
    let fileSizeBytes = 0;
    if (!this.isMemory && fs.existsSync(this.dbPath)) {
      fileSizeBytes = fs.statSync(this.dbPath).size;
    }
    const verifiedMeta = this.get('SELECT value FROM schema_meta WHERE key = ?', ['catalog_verified_at']);
    return {
      dbPath: this.isMemory ? ':memory:' : this.dbPath,
      fileSizeBytes,
      engine: 'SQLite 3 (sql.js / WASM)',
      catalogVerifiedAt: verifiedMeta ? verifiedMeta.value : VERIFIED_DATE,
      counts,
    };
  }

  resetUserData() {
    this.transaction(() => {
      this.db.run('DELETE FROM device_history;');
      this.db.run('DELETE FROM compat_history;');
      this.db.run('DELETE FROM verified_files;');
      this.db.run('DELETE FROM logs;');
      this.db.run('UPDATE checklist_state SET completed = 0, updated_at = NULL;');
      const now = new Date().toISOString();
      for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
        this.db.run(
          'INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)',
          [key, JSON.stringify(value), now]
        );
      }
    });
  }

  close() {
    if (this.db) {
      this.persist();
      this.db.close();
      this.db = null;
    }
  }
}

module.exports = { SqliteDatabase };
