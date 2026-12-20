# Controlled upgrade and rollback runbook

This runbook covers the current development deployment. It is intentionally conservative: do not upgrade the hosted n8n image or change network policy until the owner has verified access, webhook requirements and a restorable backup.

## Application/backend updates

1. Read the release notes and inspect the PRs included in the release.
2. Confirm CI is green on the exact commit intended for deployment.
3. Record the current Render service/deploy and Git commit.
4. Confirm required environment variables are present without copying their values into notes or chat.
5. Deploy the selected commit through the normal Render deployment flow.
6. Verify `/api/health`, the dashboard, recent Render logs and the core smoke tests.
7. If the deployment is unhealthy, use Render's rollback/redeploy controls to return to the last known-good application deploy. Verify health again.

Application rollback does not automatically roll back n8n data or workflow changes.

## Local application updates

1. Export the local workflow library using the in-app backup feature.
2. Keep a private copy of `platform/.env`; never commit or share it.
3. Record the current Git commit.
4. Update the repository to the approved release commit.
5. Run `npm ci` and `npm test` from `platform/`.
6. Restart the backend and Companion.
7. Confirm the dashboard, pairing, library and local n8n connection work.

If the update fails, return the working tree to the previous known-good commit and reinstall dependencies with `npm ci`. Do not overwrite the workflow library or environment file during rollback.

## n8n version changes — owner approval required

Do not change `n8nio/n8n:latest` directly on a data-bearing instance.

Before changing the hosted or local n8n image:

1. Identify the exact current image digest/version and target version.
2. Read the n8n release notes for breaking changes and migration requirements.
3. Stop new test activity and record the maintenance window.
4. Create a verified backup of the n8n database and persistent data volume. Preserve the n8n encryption key separately and securely; a database backup without the matching encryption key may not restore credentials.
5. Confirm the backup can be restored to an isolated test instance.
6. Test the target image against a copy of the data and required workflows.
7. Record the previous image reference and the rollback procedure.
8. Upgrade the test instance first; verify login, API, webhook triggers, credentials, executions and workflow activation behavior.
9. Upgrade the hosted instance only after the owner approves the result and has a tested restore path.

## n8n rollback

- Do not assume that starting an older image against a database already migrated by a newer release is safe.
- If the n8n version changed the database schema, restore the pre-upgrade database and persistent data backup together with the matching encryption key, or follow the official n8n downgrade guidance for that exact version.
- Restore into an isolated service first. Confirm owner login, API access, webhook reachability and workflow integrity before switching traffic.
- Keep the failed upgraded data copy until the restore is verified.

## Network policy changes

Before restricting inbound access, document every required owner/admin path and webhook caller. Apply changes only to a test service first. Confirm both editor access and required production webhooks. Never assume a fixed IP allowlist is compatible with all webhook callers.

## Required change record

Record the date, operator, old/new application commit, old/new n8n image, backup location (not a public URL), restore test result, smoke-test result and any unresolved issue. Never record secrets.
