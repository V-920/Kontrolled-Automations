# Kontrolled launch readiness plan

Last reviewed: 20 December 2026

This plan separates a **controlled MVP release** from a **public multi-customer SaaS launch**. Passing the MVP gates does not mean the product is production SaaS or security-certified.

## Current release position

- [x] Core Automation Builder and Website Builder interfaces are deployed on Render.
- [x] Landing page is published through GitHub Pages.
- [x] CI checks JavaScript syntax, committed workflow JSON, dependency advisories, PowerShell parsing, and automated tests.
- [x] Latest recorded automated suite: 33 tests passed, 0 failed (18 December 2026).
- [x] Backend deployment for commit `00f24fb763b11f242f237059a725a3936a71611e` completed successfully on Render (18 December 2026).
- [ ] Complete a fresh, real-browser smoke test of both builders after pulling the latest `main`.
- [ ] Complete end-to-end tests against the actual local Companion, Automation Factory, Website Factory, and a dedicated n8n test instance.
- [ ] Review and resolve the Render n8n service exposure and image-version controls described below.
- [ ] Confirm the public-facing demo, setup guide, support route, and known limitations are accurate.

## Repository and deployment audit — 20 December 2026

The repository-side audit confirmed the following:

- GitHub Actions Platform CI passed on the previous audit commit; the current PR extends coverage to Node.js 20 and Node.js 26 to cover the documented minimum and the observed Render runtime major.
- GitHub Pages deployment and the Render backend deployment were reported healthy/live in the latest account inspection. This does not replace a real browser smoke test or end-to-end n8n workflow test.
- The backend build log reported no dependency vulnerabilities at the time of inspection. CI continues to run `npm audit --audit-level=high`.
- The hosted n8n service configuration permits inbound traffic from `0.0.0.0/0`. This is a network exposure finding, not proof that the n8n editor is unauthenticated. Verify n8n authentication and choose a network policy that preserves required webhook traffic before inviting testers.
- The hosted n8n image still uses the mutable `n8nio/n8n:latest` tag. Pin a tested version only after backing up the data and confirming an upgrade/rollback path.
- The Render backend runtime was observed on Node.js 26.15.1; CI now tests both Node.js 20 and Node.js 26.

The following remain owner-side release blockers: real local Windows setup, real Companion pairing, Automation Factory and Website Factory execution, Gemini credentials, a dedicated n8n deployment test, and verified backup/restore. No live Render or n8n settings were changed during this repository audit.

## Independent repository work completed — 20 December 2026

- [x] Merged PR #32: Node.js 20/26 CI matrix, setup/checklist corrections, backend token tests, and mocked Automation/Website Factory integration coverage.
- [x] Added mocked failure-path tests for invalid generated workflow output, missing/oversized website HTML, upstream HTTP failures, and oversized upstream webhook responses.
- [x] Added backend API/static security headers and a 2.5 MB cap for generator webhook responses.
- [x] Added regression coverage for malformed JSON, static path traversal, HEAD responses, and security headers.
- [x] Added invited-tester quickstart, troubleshooting guide, tester feedback workflow, controlled-MVP release runbook, upgrade/rollback runbook, and draft release notes.
- [x] Linked release and tester documentation from the root and platform READMEs.
- [x] Recorded code-review limitations and the remaining rate-limiting/credential-storage gaps in the security review.

These are repository-side completions. They do not complete the owner-side real-device, real-n8n, backup/restore, hosted n8n network, or image-version checks below.

## Gate A — controlled MVP / invited testers

All items below should be checked before inviting external testers.

### Product and installation
- [ ] Fresh Windows setup from a clean folder, following only the published guide.
- [ ] Confirm the desktop shortcut starts Docker/n8n/Companion and opens the expected builder.
- [ ] Confirm the local Companion can be paired and disconnected cleanly.
- [ ] Automation: generate, inspect, validate, review, deploy inactive, then manually test a simple workflow.
- [ ] Automation: verify missing credentials are explained and configured only inside n8n.
- [ ] Workflow Library: save, edit, export, import into a separate test library, and deploy an inactive copy.
- [ ] Website Builder: generate a simple static page through the separate Website Factory, preview it in the sandbox, and download the HTML.
- [ ] Verify clear errors for stopped Companion, stopped n8n, invalid token, unavailable webhook, malformed output, and timeouts.
- [ ] Repeat the smoke test in a supported browser and at a narrow mobile viewport.
- [ ] Verify GitHub Pages and Render pages load over HTTPS and all navigation links work.

### Security and operations
- [ ] Use only dedicated test accounts and non-sensitive sample data.
- [ ] Confirm all generated workflows are inactive until a human reviews, tests, and activates them.
- [ ] Confirm no credentials, tokens, private workflow exports, or customer data are present in the repository, screenshots, or public issue reports.
- [ ] Keep the Companion, n8n editor/API, Docker socket, and local data private; do not expose local ports publicly.
- [ ] Review Render access controls for the hosted n8n service. The service configuration inspected on 18 December 2026 currently allows inbound traffic from `0.0.0.0/0`. Confirm that the n8n editor is protected by strong n8n authentication and determine a safe network policy that still supports required webhook traffic. Do not blindly IP-restrict it before validating legitimate webhook and owner access paths.
- [ ] Replace the mutable `n8nio/n8n:latest` image reference with a tested, pinned version and document the upgrade/rollback procedure.
- [ ] Confirm Render service health, deploy history, error logs, restart behavior, and the free-plan cold-start limitation.
- [ ] Create and test a backup/restore procedure for n8n data before storing anything important.

### Communication
- [ ] State clearly that this is an early-stage, controlled MVP, not a production multi-tenant SaaS.
- [ ] Explain that the Website Builder needs a separate configured Website Factory workflow.
- [ ] Explain that local schedules run only while the computer, Docker, and n8n are running.
- [ ] Explain that n8n credentials are configured by the user inside n8n; Kontrolled does not create third-party credentials.
- [ ] Provide a clear way to report bugs and a response expectation for invited testers.
- [ ] Do not collect personal, customer, or production data during the MVP test.

## Gate B — public multi-customer SaaS

**Not ready. Do not market the current build as a production SaaS.** The following work is required before opening it to unrestricted public use:

- [ ] Real user authentication, per-user authorization, tenant isolation, and account recovery.
- [ ] Encrypted, durable credential storage with access controls, rotation, revocation, and audit logging.
- [ ] Device-specific Companion pairing, revocation, and secure lifecycle management.
- [ ] Rate limiting, abuse prevention, quotas, and operational monitoring/alerting.
- [ ] Durable storage, backups, restore drills, incident response, and support process.
- [ ] Independent security assessment and remediation of findings.
- [ ] Privacy policy, terms, data-retention/deletion policy, and applicable legal review.
- [ ] Review n8n licensing/OEM terms for the exact intended commercial distribution model.
- [ ] Billing, pricing, cancellation/refund handling, and customer support only if a paid service is introduced.
- [ ] Load, failure-recovery, and end-to-end tests for the actual supported deployment configurations.

## Release-day runbook

1. Freeze feature changes; accept only launch-blocking fixes.
2. Pull the release commit locally and run `npm ci` and `npm test` from `platform/`.
3. Run the full Gate A smoke test using dedicated test accounts and non-sensitive data.
4. Confirm GitHub Actions is green and the intended Render deployment is live.
5. Check `/api/health`, Render events, and recent error logs.
6. Verify the public landing page, dashboard navigation, setup instructions, and bug-report path.
7. Publish release notes that state what is included, known limitations, and supported setup.
8. Invite a small, named tester group first. Pause invitations if errors, security concerns, or data-loss risks appear.

## Current known boundaries

- Shared-token access is not customer authentication or tenant isolation.
- Remote n8n API keys are held in backend process memory for a limited period in this development build.
- The local Companion uses a shared pairing token and is intended as a single-user local bridge.
- The app does not provide a production credential vault, durable customer database, or account-level audit trail.
- Workflow validation is structural and advisory; it does not prove that generated workflows are safe or semantically correct.
- Deployments create inactive workflows. Users must inspect, configure credentials, test, and activate them.
- The Website Factory is a separate integration from the AI Workflow Factory.
- No independent penetration test or formal security certification has been completed.

## Decision rule

A controlled MVP release may proceed only after every Gate A item is verified and the n8n exposure/version risks are resolved. Public multi-customer SaaS release requires Gate B to be completed and independently reviewed.


## Follow-up verification — 20 December 2026 (after PR #35)

- [x] Merged PR #35: oversized API JSON requests now receive HTTP 413 without abruptly destroying the request connection; malformed JSON continues to return HTTP 400.
- [x] Main-branch CI passed on merge commit `ff39c618925006edadbecf65c0695074f06ebc25` (run [50630876877](https://github.com/V-920/Kontrolled-Automations/actions/runs/50630876877)): Node.js 20 test suite passed (41 tests, 0 failures), Node.js 26 test job passed, JavaScript syntax checks passed, committed workflow JSON validation passed, dependency audit reported 0 vulnerabilities, and Windows PowerShell parsing passed.
- [x] Render reports the backend deployment for the same commit as `live`.
- [x] Static audit of the committed AI Workflow Factory JSON: valid JSON; 14 nodes; 16 connection edges; unique node names and IDs; no dangling connection references; inactive by default; all three language-model nodes use Google Gemini; no credential values are embedded.
- [ ] Live browser and external HTTP smoke tests remain unverified in this audit environment. The public Pages/Render URLs were not retrievable through the available inspection path, and Render log retrieval returned a temporary 503. A live deployment status is not a substitute for an external request or an end-to-end n8n execution.

### Remaining open security issues

- [ ] [#23 — Harden hosted n8n network exposure](https://github.com/V-920/Kontrolled-Automations/issues/23): hosted n8n still has a broad inbound allow rule. Do not change it until editor authentication and required webhook/owner access paths are tested.
- [ ] [#24 — Pin the hosted n8n image](https://github.com/V-920/Kontrolled-Automations/issues/24): hosted image still uses the mutable `n8nio/n8n:latest` reference. Do not change it until a backup has been restored to an isolated test instance and both factories pass.
- [ ] [#34 — Trusted-proxy-aware rate limiting](https://github.com/V-920/Kontrolled-Automations/issues/34): no limiter was shipped because the exact trusted client-IP/origin-authentication contract is not sufficiently established. See the client-IP trust review in [SECURITY-REVIEW.md](platform/SECURITY-REVIEW.md).

The repository-side work is in good shape, but Gate A remains blocked on real owner-machine testing, n8n authentication/network hardening, image upgrade safety, and backup/restore verification. Gate B remains out of scope for this controlled MVP.
