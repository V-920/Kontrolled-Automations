# Kontrolled 0.1.0 — controlled MVP release notes

<text>

**Status:** Draft for a controlled, invited-tester release. This is not a public SaaS launch announcement.

</text>

## Included

- Automation Builder for generating or importing n8n workflow definitions.
- Workflow structure validation and advisory warnings for selected node types that may access host commands, files or custom JavaScript.
- Explicit review before deployment; created workflows remain inactive until the user configures, tests and activates them in n8n.
- Local Kontrolled Companion for browser-to-local-n8n generation and deployment.
- Separate Website Builder integration using a separately configured Website Factory workflow.
- Local-first workflow library with JSON backup/export and supported backup import.
- Windows PowerShell shortcut installer and launcher for starting Docker/n8n/Companion.
- Render-hosted backend/dashboard and GitHub Pages landing page.
- CI coverage on Node.js 20 and Node.js 26, dependency audit, JavaScript syntax checks, workflow JSON validation, PowerShell parsing and automated tests.

## Important limitations

- Shared-token access is not individual user authentication or tenant isolation.
- Remote n8n API keys are held in backend process memory for a limited period; there is no production credential vault.
- Companion pairing uses a shared token; device-level identity and revocation are not implemented.
- Local workflow library data is stored on the local computer and is not cloud-synced.
- Local schedules run only while the computer, Docker and n8n are running.
- Website generation requires a separately configured Website Factory.
- Kontrolled does not create third-party credentials. Configure credentials inside n8n.
- Workflow validation is structural and advisory, not a proof of safety or correctness.
- Workflows are created inactive and must be manually inspected and tested before activation.
- The current hosted n8n network policy and mutable image tag require owner-side review before inviting testers.
- No independent penetration test or formal security certification has been completed.

## Before calling this a release

Complete every applicable Gate A item in [LAUNCH-PLAN.md](../LAUNCH-PLAN.md) and [RELEASE-RUNBOOK.md](RELEASE-RUNBOOK.md). In particular, verify hosted n8n access controls, backup/restore, the Windows setup, both generation factories, local Companion pairing and a real end-to-end workflow deployment.

## Feedback

Invited testers should use [TESTER-FEEDBACK.md](TESTER-FEEDBACK.md) and the [bug report template](BUG-REPORT-TEMPLATE.md). Never submit secrets or customer data.
