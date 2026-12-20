# Kontrolled controlled-MVP release runbook

This runbook is for the project owner. A green CI run is necessary but not sufficient for release.

## Release scope

The current release target is a controlled MVP for a small, invited tester group. It is not a public multi-tenant SaaS. Do not promise production-grade accounts, tenant isolation, credential vaulting, 24/7 local workflow execution or formal security certification.

## Gate 0 — code and change control

- [ ] Freeze non-essential feature work.
- [ ] Review all open PRs and merge only changes with passing required checks.
- [ ] Confirm the release commit on `main`.
- [ ] Confirm GitHub Actions passes on that exact commit (Node.js 20 and 26, dependency audit, tests, PowerShell syntax).
- [ ] Confirm Pages and Render deployments correspond to the intended commit.
- [ ] Record the last known-good application deploy and rollback path.

## Gate 1 — hosted service safety

- [ ] Verify n8n editor authentication is enabled and owner login is secure.
- [ ] Resolve the hosted n8n broad inbound network policy without breaking legitimate webhook callers.
- [ ] Pin a tested n8n image version after a verified backup and rollback drill.
- [ ] Confirm no local API key, Companion token, generator secret or n8n encryption key is exposed in Render frontend assets or repository files.
- [ ] Confirm backend health and inspect recent Render logs for startup errors.
- [ ] Confirm the free-plan cold-start behavior is explained to testers.

## Gate 2 — owner-machine smoke test

- [ ] Follow the published setup guide from a clean clone/folder.
- [ ] Run the Windows shortcut installer and confirm Docker, n8n and Companion startup.
- [ ] Pair the hosted dashboard with the local Companion.
- [ ] Generate, inspect, validate and deploy a simple manual-trigger workflow to a dedicated test n8n instance.
- [ ] Confirm the workflow is inactive after deployment.
- [ ] Configure test credentials inside n8n, execute with non-sensitive sample data, then deactivate/delete the test workflow when finished.
- [ ] Test Website Factory separately: generate, inspect the sandbox preview and download HTML.
- [ ] Test stopped Companion, stopped n8n, wrong token, missing webhook, malformed factory response and timeout handling.
- [ ] Test the narrow mobile layout and supported browser navigation.

## Gate 3 — tester operations

- [ ] Select a small, named tester group and grant access privately.
- [ ] Give testers the [quickstart](TESTER-QUICKSTART.md), [troubleshooting guide](TROUBLESHOOTING.md) and [bug report template](BUG-REPORT-TEMPLATE.md).
- [ ] Explain the data restrictions and known MVP limitations before testing.
- [ ] Use a defined owner contact and review cadence.
- [ ] Pause new invitations if a security issue, repeated failure or data-loss risk appears.

## Release sequence

1. Announce the exact version/commit and what changed.
2. Invite only the approved tester group.
3. Monitor Render health, deploy events and error logs during the initial test window.
4. Collect reproducible bug reports with secrets removed.
5. Triage blockers before adding more testers.
6. Publish a short changelog and known-issues update after fixes.

## Stop conditions

Pause the release or new invitations if:
- n8n editor authentication cannot be confirmed;
- a required network restriction breaks owner or webhook access;
- backup/restore has not been verified before an n8n image change;
- a token, API key or encryption key is exposed;
- workflows activate unexpectedly or deploy to the wrong instance;
- test data is lost or exposed;
- critical generation, validation or deployment errors cannot be recovered safely.

## Related runbooks

- [Tester quickstart](TESTER-QUICKSTART.md)
- [Troubleshooting](TROUBLESHOOTING.md)
- [Upgrade and rollback](UPGRADE-ROLLBACK.md)
- [Security review](SECURITY-REVIEW.md)
- [Launch plan](../LAUNCH-PLAN.md)
