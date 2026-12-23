# OPECLAX Master Control Center — Approval workflow

## Scope

The Approval Center provides one team queue for requests involving:
- code changes and project updates;
- data operations and synchronization;
- deployments and publishing;
- access and permission changes;
- configuration changes.

The registered projects remain independent. Approval records refer to a project/repository but do not combine repositories, credentials, databases or deployment targets.

## Roles

- **Owner**: existing Sanddesk account with the `admin` role. Can manage team membership and approve all request types.
- **Approver**: an existing Sanddesk account explicitly added by the owner. Can submit and decide non-Production requests.
- **Viewer**: can read the queue only.
- **Production**: approval is owner-only, regardless of team role.

To add a team member, the person must first have an existing Sanddesk account. The owner can then add the account by its registered email address and choose Approver or Viewer. Revoking a member sets the membership inactive; it does not delete the Sanddesk account.

## Approval semantics

An approval changes only the request record's status and writes an audit event. It does **not** execute an external operation. In particular, approval does not:
- merge a GitHub pull request;
- deploy or promote a Vercel or Cloudflare deployment;
- publish a website or media asset;
- mutate production data, DNS, storage objects or credentials;
- grant permissions in an external provider.

Provider-specific execution must be implemented as a separate, narrowly scoped action with its own confirmation and read-back verification. Production execution remains blocked until the account owner explicitly authorizes it.

## Database migration

The feature adds these MySQL tables:
- `approvalTeamMembers`
- `approvalRequests`
- `approvalAuditEvents`

Apply `drizzle/0002_master_control_approvals.sql` to the **Preview database only** after confirming that the configured `DATABASE_URL` points to the Preview database. Do not apply this migration to Production as part of this pull request. The migration is intentionally not run by CI or by the frontend.

## Verification

After Preview database migration:
1. Sign in as the account owner and open Approval Center.
2. Add a test account as Viewer and confirm it can read but cannot submit or decide.
3. Add a test account as Approver and confirm it can submit and decide a Preview request.
4. Confirm the Approver cannot approve a Production request.
5. Confirm the Owner can approve or reject a Production request.
6. Confirm each request and decision appears in the audit history.
7. Confirm approvals do not invoke GitHub, Vercel, Cloudflare, DNS, storage or publishing APIs.

## Protected release constraints

- Pull request #8 is historical and already merged. Do not rewrite or revert its history.
- This feature is developed on `feat/master-control-approval-center`.
- Do not merge this pull request without the owner's separate approval.
- Do not deploy Production or change existing production projects.
- Existing project repositories and deployments remain independent.