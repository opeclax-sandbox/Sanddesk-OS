CREATE TABLE `approvalTeamMembers` (
  `id` varchar(64) NOT NULL,
  `userId` int NOT NULL,
  `role` enum('approver','viewer') NOT NULL DEFAULT 'viewer',
  `active` boolean NOT NULL DEFAULT true,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `approvalTeamMembers_user_unique` (`userId`),
  KEY `approvalTeamMembers_active_role_idx` (`active`, `role`),
  CONSTRAINT `approvalTeamMembers_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE TABLE `approvalRequests` (
  `id` varchar(64) NOT NULL,
  `title` varchar(180) NOT NULL,
  `summary` text NOT NULL,
  `kind` enum('code','project_update','data','deployment','publishing','access','sync','configuration') NOT NULL,
  `projectId` varchar(128) NOT NULL,
  `repository` varchar(255) DEFAULT NULL,
  `environment` enum('preview','production','other') NOT NULL DEFAULT 'other',
  `targetUrl` varchar(2048) DEFAULT NULL,
  `payload` json DEFAULT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `requestedBy` int NOT NULL,
  `decidedBy` int DEFAULT NULL,
  `decisionNote` text,
  `decidedAt` timestamp(3) NULL DEFAULT NULL,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `approvalRequests_status_created_idx` (`status`, `createdAt`),
  KEY `approvalRequests_project_idx` (`projectId`, `createdAt`),
  KEY `approvalRequests_requester_idx` (`requestedBy`),
  CONSTRAINT `approvalRequests_requester_fk` FOREIGN KEY (`requestedBy`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `approvalRequests_decider_fk` FOREIGN KEY (`decidedBy`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE TABLE `approvalAuditEvents` (
  `id` varchar(64) NOT NULL,
  `actorId` int NOT NULL,
  `requestId` varchar(64) DEFAULT NULL,
  `action` varchar(64) NOT NULL,
  `detail` json DEFAULT NULL,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `approvalAuditEvents_request_idx` (`requestId`, `createdAt`),
  KEY `approvalAuditEvents_actor_idx` (`actorId`, `createdAt`),
  CONSTRAINT `approvalAuditEvents_actor_fk` FOREIGN KEY (`actorId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
);
