CREATE TABLE IF NOT EXISTS agentic_records (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  record_type TEXT NOT NULL,
  name TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_agentic_records_owner_type_updated
  ON agentic_records(owner_id, record_type, updated_at DESC);

CREATE TABLE IF NOT EXISTS agentic_events (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  record_id TEXT,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agentic_events_owner_created
  ON agentic_events(owner_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ux_agentic_records_owner_type_name
  ON agentic_records(owner_id, record_type, name);
