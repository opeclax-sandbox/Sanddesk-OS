-- DRAFT ONLY: Workflow Builder -> Sanddesk-OS MySQL schema
-- Location: documentation draft; NOT an executable Drizzle migration.
-- Do not apply to production. Generate the final migration from drizzle/schema.ts
-- with the repository's pinned drizzle-kit version after schema review.
--
-- Verified parent key: users.id INT AUTO_INCREMENT (signed).
-- Therefore every userId below is INT signed, matching users.id exactly.
-- Naming follows the repository's existing camelCase convention.

CREATE TABLE `workflows` (
  `id` varchar(64) NOT NULL,
  `userId` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `description` text,
  `nodes` json NOT NULL,
  `edges` json NOT NULL,
  `visibility` enum('private','public') NOT NULL DEFAULT 'private',
  `schemaVersion` int NOT NULL DEFAULT 1,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT `workflows_pk` PRIMARY KEY (`id`),
  KEY `workflows_user_updated_idx` (`userId`, `updatedAt`),
  KEY `workflows_visibility_idx` (`visibility`),
  CONSTRAINT `workflows_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE `integrations` (
  `id` varchar(64) NOT NULL,
  `userId` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `type` varchar(100) NOT NULL,
  `configCiphertext` text NOT NULL,
  `isManaged` boolean NOT NULL DEFAULT false,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT `integrations_pk` PRIMARY KEY (`id`),
  KEY `integrations_user_idx` (`userId`),
  CONSTRAINT `integrations_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE `workflowExecutions` (
  `id` varchar(64) NOT NULL,
  `workflowId` varchar(64) NOT NULL,
  `userId` int NOT NULL,
  `status` enum('pending','running','success','error','cancelled') NOT NULL DEFAULT 'pending',
  `input` json,
  `output` json,
  `error` text,
  `startedAt` timestamp(3) NULL,
  `completedAt` timestamp(3) NULL,
  `durationMs` int unsigned,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `workflowExecutions_pk` PRIMARY KEY (`id`),
  KEY `workflowExecutions_workflow_created_idx` (`workflowId`, `createdAt`),
  KEY `workflowExecutions_user_created_idx` (`userId`, `createdAt`),
  KEY `workflowExecutions_status_idx` (`status`),
  CONSTRAINT `workflowExecutions_workflow_fk` FOREIGN KEY (`workflowId`) REFERENCES `workflows` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `workflowExecutions_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE `workflowExecutionLogs` (
  `id` varchar(64) NOT NULL,
  `executionId` varchar(64) NOT NULL,
  `nodeId` varchar(255),
  `nodeName` varchar(255),
  `nodeType` varchar(100),
  `status` enum('pending','running','success','error') NOT NULL DEFAULT 'pending',
  `input` json,
  `output` json,
  `error` text,
  `startedAt` timestamp(3) NULL,
  `completedAt` timestamp(3) NULL,
  `durationMs` int unsigned,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `workflowExecutionLogs_pk` PRIMARY KEY (`id`),
  KEY `workflowExecutionLogs_execution_created_idx` (`executionId`, `createdAt`),
  KEY `workflowExecutionLogs_node_idx` (`nodeId`),
  CONSTRAINT `workflowExecutionLogs_execution_fk` FOREIGN KEY (`executionId`) REFERENCES `workflowExecutions` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE `workflowApiKeys` (
  `id` varchar(64) NOT NULL,
  `workflowId` varchar(64) NOT NULL,
  `userId` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `keyHash` varchar(255) NOT NULL,
  `keyPrefix` varchar(32) NOT NULL,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `lastUsedAt` timestamp(3) NULL,
  `expiresAt` timestamp(3) NULL,
  `revokedAt` timestamp(3) NULL,
  CONSTRAINT `workflowApiKeys_pk` PRIMARY KEY (`id`),
  CONSTRAINT `workflowApiKeys_keyHash_unique` UNIQUE (`keyHash`),
  KEY `workflowApiKeys_workflow_idx` (`workflowId`),
  KEY `workflowApiKeys_user_idx` (`userId`),
  CONSTRAINT `workflowApiKeys_workflow_fk` FOREIGN KEY (`workflowId`) REFERENCES `workflows` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `workflowApiKeys_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Review gates before conversion into a generated Drizzle migration:
-- 1. Confirm source ID formats and maximum lengths.
-- 2. Confirm MySQL server version supports the selected JSON/timestamp syntax.
-- 3. Confirm source API-key hash algorithm and stored hash representation.
-- 4. Confirm AES-256-GCM key availability and iv:authTag:ciphertext compatibility.
-- 5. Generate migration from schema.ts; do not hand-edit drizzle/meta/_journal.json.
-- 6. Apply only to a disposable test database with a separate DATABASE_URL.
-- 7. Do not run db:push or db:migrate against production during this exercise.
