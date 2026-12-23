ALTER TABLE `users` ADD COLUMN `passwordHash` varchar(255) NULL;

--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `registrationRequests` (
  `id` varchar(64) NOT NULL,
  `name` varchar(120) NOT NULL,
  `email` varchar(320) NOT NULL,
  `passwordHash` varchar(255) NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `expiresAt` timestamp(3) NOT NULL,
  `decidedAt` timestamp(3) NULL,
  `decidedBy` varchar(320) NULL,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `registrationRequests_id` PRIMARY KEY(`id`),
  KEY `registrationRequests_email_status_idx` (`email`, `status`),
  KEY `registrationRequests_expires_idx` (`expiresAt`)
);

--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `registrationApprovalTokens` (
  `id` varchar(64) NOT NULL,
  `requestId` varchar(64) NOT NULL,
  `adminEmail` varchar(320) NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` timestamp(3) NOT NULL,
  `usedAt` timestamp(3) NULL,
  `createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `registrationApprovalTokens_id` PRIMARY KEY(`id`),
  CONSTRAINT `registrationApprovalTokens_tokenHash_unique` UNIQUE (`tokenHash`),
  CONSTRAINT `registrationApprovalTokens_request_admin_unique` UNIQUE (`requestId`, `adminEmail`),
  KEY `registrationApprovalTokens_request_idx` (`requestId`),
  CONSTRAINT `registrationApprovalTokens_requestId_registrationRequests_id_fk`
    FOREIGN KEY (`requestId`) REFERENCES `registrationRequests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
