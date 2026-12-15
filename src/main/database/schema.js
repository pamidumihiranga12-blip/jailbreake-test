'use strict';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tools (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  type TEXT NOT NULL,
  developer TEXT NOT NULL,
  description TEXT NOT NULL,
  supported_soc_groups TEXT NOT NULL,
  supported_ios_summary TEXT NOT NULL,
  supported_platforms TEXT NOT NULL,
  latest_version TEXT NOT NULL,
  latest_release_date TEXT,
  is_prerelease INTEGER NOT NULL DEFAULT 0,
  github_repo TEXT,
  official_url TEXT NOT NULL,
  docs_url TEXT NOT NULL,
  release_url TEXT NOT NULL,
  primary_asset_name TEXT,
  primary_asset_url TEXT,
  primary_asset_size INTEGER,
  primary_asset_sha256 TEXT,
  primary_asset_sha1 TEXT,
  hash_source TEXT,
  package_managers TEXT,
  install_steps_json TEXT NOT NULL,
  limitations_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  verified_at TEXT NOT NULL,
  last_checked_at TEXT,
  remote_latest_version TEXT,
  remote_release_url TEXT,
  remote_published_at TEXT,
  remote_check_status TEXT
);

CREATE TABLE IF NOT EXISTS compatibility_rules (
  id TEXT PRIMARY KEY,
  soc_group TEXT NOT NULL,
  ios_min TEXT NOT NULL,
  ios_max TEXT NOT NULL,
  build_constraint TEXT,
  support_level TEXT NOT NULL,
  tool_id TEXT,
  method_name TEXT NOT NULL,
  architecture_note TEXT,
  recommended INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
  limitations_json TEXT NOT NULL,
  prep_steps_json TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  FOREIGN KEY (tool_id) REFERENCES tools(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_compat_soc_group ON compatibility_rules(soc_group);

CREATE TABLE IF NOT EXISTS device_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  detected_at TEXT NOT NULL,
  model_name TEXT,
  product_type TEXT,
  soc TEXT,
  ios_version TEXT,
  build_number TEXT,
  connection_mode TEXT NOT NULL,
  backend_used TEXT NOT NULL,
  battery_percent INTEGER,
  battery_charging INTEGER,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS compat_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  checked_at TEXT NOT NULL,
  product_type TEXT NOT NULL,
  model_name TEXT,
  soc TEXT,
  ios_version TEXT NOT NULL,
  build_number TEXT,
  overall_status TEXT NOT NULL,
  matched_count INTEGER NOT NULL,
  matched_tools_json TEXT NOT NULL,
  source_snapshot TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS checklist_state (
  item_id TEXT PRIMARY KEY,
  completed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS verified_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  verified_at TEXT NOT NULL,
  tool_id TEXT,
  file_name TEXT NOT NULL,
  file_path_redacted TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  algorithm TEXT NOT NULL,
  computed_hash TEXT NOT NULL,
  expected_hash TEXT,
  match_status TEXT NOT NULL,
  FOREIGN KEY (tool_id) REFERENCES tools(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  level TEXT NOT NULL,
  module TEXT NOT NULL,
  message TEXT NOT NULL,
  context_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_logs_level ON logs(level);
CREATE INDEX IF NOT EXISTS idx_logs_module ON logs(module);
`;

module.exports = { SCHEMA_SQL };
