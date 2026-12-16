# Workflow Builder: isolated Neon PostgreSQL design

## Scope

Workflow Builder gets a separate PostgreSQL Drizzle schema and migration directory. The existing Sanddesk application database remains MySQL and continues to use `DATABASE_URL`, `server/db.ts`, and `drizzle/schema.ts`.

The new Drizzle config reads only `WORKFLOW_DATABASE_URL`. Do not point it at the existing Control Center database until the target database/branch and migration have been explicitly approved.

## Identity

- Authenticated identity is the provider JWT `openId` claim.
- Store it as PostgreSQL `text` in `user_open_id`; the JWT claim has no verified maximum length.
- Do not create a second `users` table.
- Do not create a foreign key to MySQL `users.id`; cross-database foreign keys are not supported.
- The server must derive `openId` from the verified request context/JWT, never from an untrusted client-supplied owner field.
- Ownership queries must include `user_open_id = authenticatedOpenId`.

## Type mapping

| MySQL source | PostgreSQL target |
| --- | --- |
| `mysqlEnum` | named `pgEnum` |
| `json` | `jsonb` |
| `timestamp(..., fsp: 3)` | `timestamptz(3)` |
| unsigned `durationMs` | `integer` plus non-negative CHECK |
| `userId INT FK users.id` | `user_open_id TEXT`, no FK |

Timestamps are stored as timezone-aware instants at millisecond precision. Application code must explicitly update `updated_at`; PostgreSQL does not inherit MySQL's `ON UPDATE CURRENT_TIMESTAMP` behavior.

## Tables and relationships

Five data tables are created: `workflows`, `integrations`, `workflowExecutions`, `workflowExecutionLogs`, and `workflowApiKeys`, plus three enum types. There is no `users` table. Internal relationships are retained:
- executions → workflows (RESTRICT)
- execution logs → executions (CASCADE)
- API keys → workflows (CASCADE)

The owner identity is indexed where owner-scoped listing/lookup is expected. The migration intentionally does not add a workflowApiKeys/workflow index absent from the source Drizzle schema.

## Migration safety

1. Provision/confirm a dedicated Workflow Builder PostgreSQL database or branch.
2. Set `WORKFLOW_DATABASE_URL` only in the migration environment; never reuse `DATABASE_URL`.
3. Inspect generated SQL and compare it to the checked-in SQL migration.
4. Back up the target and run migration on a disposable Neon branch first.
5. Verify all five tables, three enum types, three foreign keys, and ten indexes.
6. Only then request explicit approval for production Neon migration.

No production migration has been run by adding these files.


## Adapter implementation and isolated branch validation

The application adapter is `server/workflow-db.ts` and uses Drizzle's Neon HTTP driver. It reads only `WORKFLOW_DATABASE_URL`; it does not fall back to `DATABASE_URL` or share the MySQL pool. Callers obtain the database together with the owner identity from the authenticated Sanddesk user via `getWorkflowDbForUser(user)`.

A Vitest unit file, `server/workflow-db.test.ts`, covers the missing dedicated URL guard and authenticated identity requirement.

### Neon disposable-branch smoke test (2026-12-17)

- Project: `divine-poetry-63262547`
- Parent: `br-cold-river-bigmlqcp`
- Temporary branch: `br-crimson-rain-biq48h0a` (`workflow-builder-pg-validation-20261217`)
- Applied the checked-in DDL to the temporary branch only.
- Verified: 5 Workflow Builder tables, 3 enum types, 3 internal foreign keys, 10 indexes, and 2 non-negative duration CHECK constraints.
- Inserted smoke-test rows into all five tables and read them back successfully, including JSONB data and FK-linked execution/log/key rows.
- Confirmed the parent branch still had 0 Workflow Builder tables and retained 2 `audit_events` rows.
- Deleted the temporary branch after validation.

This was a database DDL/CRUD smoke test using the Neon SQL connector. It did not execute the TypeScript adapter against a live connection, run the Vitest suite, regenerate Drizzle migrations, or validate the package lockfile. Those checks remain pending. No migration was applied to the parent branch.
