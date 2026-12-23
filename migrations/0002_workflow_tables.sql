-- Sanddesk-OS D1 migration 0002: native workflow API storage.
-- Safe to apply repeatedly; existing auth and approval tables are unchanged.
CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY,
  userId INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  description TEXT,
  nodes TEXT NOT NULL,
  edges TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','public')),
  schemaVersion INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS workflows_user_updated_idx ON workflows(userId, updatedAt);
CREATE INDEX IF NOT EXISTS workflows_visibility_idx ON workflows(visibility);

CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  userId INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  configCiphertext TEXT NOT NULL,
  isManaged INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS integrations_user_idx ON integrations(userId);

CREATE TABLE IF NOT EXISTS workflowExecutions (
  id TEXT PRIMARY KEY,
  workflowId TEXT NOT NULL REFERENCES workflows(id),
  userId INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','success','error','cancelled')),
  input TEXT,
  output TEXT,
  error TEXT,
  startedAt TEXT,
  completedAt TEXT,
  durationMs INTEGER,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS workflowExecutions_workflow_created_idx ON workflowExecutions(workflowId, createdAt);
CREATE INDEX IF NOT EXISTS workflowExecutions_user_created_idx ON workflowExecutions(userId, createdAt);
CREATE INDEX IF NOT EXISTS workflowExecutions_status_idx ON workflowExecutions(status);

CREATE TABLE IF NOT EXISTS workflowExecutionLogs (
  id TEXT PRIMARY KEY,
  executionId TEXT NOT NULL REFERENCES workflowExecutions(id) ON DELETE CASCADE,
  nodeId TEXT,
  nodeName TEXT,
  nodeType TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','success','error')),
  input TEXT,
  output TEXT,
  error TEXT,
  startedAt TEXT,
  completedAt TEXT,
  durationMs INTEGER,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS workflowExecutionLogs_execution_created_idx ON workflowExecutionLogs(executionId, createdAt);
CREATE INDEX IF NOT EXISTS workflowExecutionLogs_node_idx ON workflowExecutionLogs(nodeId);

CREATE TABLE IF NOT EXISTS workflowApiKeys (
  id TEXT PRIMARY KEY,
  workflowId TEXT NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  userId INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  keyHash TEXT NOT NULL UNIQUE,
  keyPrefix TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lastUsedAt TEXT,
  expiresAt TEXT,
  revokedAt TEXT
);
CREATE INDEX IF NOT EXISTS workflowApiKeys_user_idx ON workflowApiKeys(userId);
