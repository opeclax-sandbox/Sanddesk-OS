CREATE TABLE IF NOT EXISTS agentic_sessions (
  session_hash TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  github_login TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agentic_sessions_expiry
  ON agentic_sessions(expires_at);
