# Kontrolled controlled-tester quickstart

This guide is for invited testers of the development MVP. It is not a public SaaS onboarding guide.

## Before you start

- Use a dedicated test n8n instance or workspace.
- Use non-sensitive sample data and test-only app credentials.
- Do not connect production accounts or paste customer information.
- Keep n8n, Docker, the Companion and all local ports private.
- The owner must provide the approved dashboard URL and the access/pairing setup instructions privately. Never put tokens in an issue, screenshot or shared document.

## What you need

- Windows 10/11 (the current one-click launcher is a Windows PowerShell script).
- Node.js 20.11 or newer, npm and Docker Desktop.
- Access to the invited Kontrolled dashboard.
- A local n8n instance with owner setup complete.
- The AI Workflow Factory imported, configured with a test model credential, and active.
- If testing website generation, a separate Website Factory workflow configured and active.

## First launch

1. Follow [the local setup guide](public/docs/local-setup.html) exactly.
2. Configure secrets in your private `platform/.env` file. Never commit that file.
3. Run the Kontrolled desktop shortcut or start n8n and the Companion using the setup guide.
4. Open the approved dashboard and enter the access and Companion pairing tokens provided by the project owner.
5. Confirm the Companion shows as connected before trying local generation or deployment.

## Automation test

1. Enter a small, clear prompt for a harmless manual-trigger workflow.
2. Generate the workflow.
3. Read the setup requirements and inspect every node, parameter and connection.
4. Run validation and resolve all errors.
5. Confirm the review step, then deploy to the dedicated test n8n instance.
6. Confirm the workflow is created inactive.
7. Configure only test credentials inside n8n, test with sample data, and activate only if the owner has approved the test.

## Website test

1. Confirm the separate Website Factory is configured.
2. Enter a short brief for a static, non-sensitive sample page.
3. Generate, inspect the preview and verify the sandboxed preview behaves as expected.
4. Download the HTML only if the test requires it. Do not publish it with private content.

## Report a problem

Use [BUG-REPORT-TEMPLATE.md](BUG-REPORT-TEMPLATE.md). Include the exact steps, expected/actual result, browser and versions, and redacted error messages. Never include access tokens, API keys, webhook secrets, private webhook URLs, credentials, personal data or customer data.

## Known limitations

- This is a controlled development MVP, not a production multi-user SaaS.
- The backend uses shared-token access; it does not provide individual tester accounts or tenant isolation.
- Local workflows and schedules run only while the computer, Docker and n8n are running.
- The Website Factory is separate from the Automation Factory.
- Generated workflows are created inactive. Kontrolled does not create third-party credentials for you.
- The project owner may pause testing if a security, reliability or data-loss concern appears.
