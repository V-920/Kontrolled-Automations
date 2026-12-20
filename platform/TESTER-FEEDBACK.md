# Invited tester feedback workflow

This process is for the controlled MVP test group. It is not a public support SLA.

## 1. Before submitting

- Reproduce the issue once if doing so is safe.
- Note the exact action and steps that caused it.
- Record expected versus actual behavior.
- Capture browser, operating system, Node.js and n8n versions when relevant.
- Remove tokens, API keys, credentials, private webhook URLs, personal information and customer data from all logs and screenshots.

Use [BUG-REPORT-TEMPLATE.md](BUG-REPORT-TEMPLATE.md).

## 2. Triage categories

| Priority | Meaning | Example |
| --- | --- | --- |
| P0 — Stop testing | Security exposure, data loss, wrong-instance deployment, unexpected workflow activation | Stop the affected test immediately and notify the project owner privately. |
| P1 — Blocker | A core feature cannot be used and there is no safe workaround | Companion cannot pair for any tester; generation or deployment is consistently unavailable. |
| P2 — Major | A key flow is unreliable but a safe workaround exists | Website preview fails while HTML generation succeeds. |
| P3 — Minor | Cosmetic issue, confusing copy or low-impact inconvenience | Misaligned label or unclear helper text. |

## 3. Owner triage checklist

For each report:

1. Confirm the report contains no secrets or sensitive data. If it does, restrict access and rotate exposed credentials as appropriate; do not quote the secret in comments.
2. Reproduce using a dedicated test account and non-sensitive sample data.
3. Identify whether the failure is in the dashboard, backend, Companion, n8n, factory workflow or external integration.
4. Record the affected commit/version and relevant redacted logs.
5. Label as bug, documentation, usability or environment/setup issue.
6. Assign a priority and a next action.
7. Add a regression test for reproducible code defects where practical.
8. Close only after the fix is verified or the limitation is documented.

## 4. Pause conditions

Pause new testing and notify the project owner if a report suggests:
- leaked access tokens, API keys, webhook secrets or encryption keys;
- access to another person's n8n instance or data;
- workflows activating or deploying to an unexpected destination;
- data loss, corrupted workflow-library backups or failed restore;
- exposed n8n editor, Docker socket, local API or Companion port;
- a security weakness that cannot be contained.

## 5. Feedback cadence

The project owner should review new reports during the controlled test window, communicate whether each report is accepted, needs more reproduction detail, or is a known limitation, and publish a short summary of fixes after each tester round. Do not promise a response time that has not been staffed.
