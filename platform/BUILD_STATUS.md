# Kontrolled build status — 23 November 2026

## Changes in this revision

- Improved n8n webhook handling for direct JSON responses, n8n item arrays, and common `json`, `output`, and `data` wrappers.
- Added clearer errors for connection failures, timeouts, non-JSON responses, and non-success HTTP responses.
- Upstream n8n failures now return HTTP 502 from the Kontrolled API rather than being mislabeled as malformed client requests.
- Kept the automation and website generation flows separate; Website Builder still requires its own n8n webhook.
- Reformatted JavaScript, CSS, and HTML files for easier reading.
- Added `.editorconfig`, Prettier configuration, and `format` / `format:check` scripts for consistent formatting going forward.
- Refined generator-page styling, focus states, responsive layouts, buttons, result panels, and deployment cards.
- Expanded the README with webhook URL setup and troubleshooting instructions.

## Verification performed in this revision

- `npm test`: 9 passed, 0 failed.
- JavaScript syntax checks passed for server, companion, frontend and tests.
- Both CSS files parsed successfully.
- Factory workflow JSON parsed successfully; webhook is configured for POST `/webhook/automation-factory`.
- Automation page, Website Builder page, CSS files, and frontend JavaScript returned HTTP 200 from the local Kontrolled server.
- Mock n8n integration test: Kontrolled sent the prompt to a local mock webhook and successfully normalized its item-array response into a workflow, requirements, and setup manifest.
- Mock upstream failure test: an unreachable n8n endpoint produced a clear HTTP 502 error.

## Still requires the user's real n8n setup

- The supplied AI Workflow Factory has not been run against the user's live n8n instance or Gemini credentials in this environment.
- The user must import and activate the factory, then copy its **Production URL** into `GENERATOR_WEBHOOK_URL` in `.env`.
- The Website Builder requires a separate n8n webhook that returns generated HTML.
- Remote and local deployment still require the user's actual n8n API key(s) and environment setup.
- This remains a development MVP, not a production multi-tenant SaaS. Replace the shared access token, in-memory API-key storage, and basic companion pairing before public launch.

## Deployment-readiness pass — 2 December 2026

- Added `render.yaml` for a Render Node web service with health check `/api/health` and generated backend access token.
- Backend now binds to `0.0.0.0` by default in production (while remaining loopback-only in local development); Render's injected `PORT` remains supported.
- Fixed static `HEAD` responses so they do not include a response body.
- Made the local Companion's CORS allowlist configurable through `KONTROLLED_APP_ORIGINS`, while retaining localhost development origins and loopback-only binding.
- Corrected README setup instructions: the archive contains `.env.example`, not a configured `.env`.
- Documented an important topology limitation: a Render backend cannot reach the user's local n8n at `127.0.0.1`; the Companion currently supports local connection/deployment but not AI-generation proxying.

### Verification

- `npm test`: 9 passed, 0 failed.
- Node syntax checks passed for server and Companion modules.
- AI Workflow Factory JSON parses successfully.
- Smoke test: backend health endpoint returned HTTP 200; homepage returned HTTP 200; production bind address was `0.0.0.0`.
- Prettier check could not run because dev dependencies are not installed in this environment; no formatting changes were made by that command.

### Still required

- Configure local `.env` with newly generated unique secrets and actual n8n API key.
- Import/activate AI Workflow Factory in the user's n8n instance and configure Gemini credentials.
- Implement the Companion generation proxy before combining Render-hosted backend with local-only n8n for end-to-end AI generation.
- Configure a separate Website Builder workflow if that feature is required.

## Companion generation proxy — 2 December 2026

Completed the Render + local n8n generation bridge:

- Added `companion/generator-client.js` to validate prompt length, call the locally configured AI Workflow Factory webhook, normalize common n8n response wrappers, cap response size, reject redirects, and enforce a 90-second timeout.
- Added authenticated `POST /generate` to the local Companion. It requires the Companion pairing token and an allowed browser origin, and reads generator URL/secret only from the local environment.
- Updated the Automation Builder to require a successful Companion connection before enabling AI generation. Generation now goes from browser to local Companion to local n8n; backend workflow validation remains in place.
- Fixed local n8n connection testing so loopback connections use local-host validation rather than the remote public-DNS restriction.
- Updated `.env.example`, README, and the local setup guide for the new flow.
- Added unit and integration tests for prompt validation, response normalization, origin enforcement, pairing-token enforcement, and the generation proxy.

Verification: `npm test` passes (15 tests). JavaScript syntax checks and local server smoke checks are also part of the final verification. Live Gemini generation and real n8n deployment still require the user to configure n8n, Gemini credentials, the factory webhook, and local API/pairing tokens.


## Security and launch-readiness pass — 7 December 2026

Completed in the merged security-hardening change:

- Remote n8n hostnames are resolved before connecting; the verified public IP is pinned for both connection testing and later deployment, while HTTPS certificate checks continue to use the original hostname.
- Expanded rejection of reserved IPv4 and special-purpose IPv6 destinations, including IPv4-mapped IPv6 loopback addresses.
- n8n API responses are capped at 1 MB and API requests have a 12-second timeout.
- Companion request bodies are capped without continuing to buffer oversized payloads.
- Browser Companion addresses are restricted to loopback before the pairing token is sent.
- Imported workflow JSON now receives the same validation and explicit review confirmation as AI-generated workflows.
- Added a security review, refreshed demo readiness checks, linked the security documentation, and switched CI dependency installation to reproducible `npm ci`.

### Verification

- GitHub Actions: 19 tests passed, 0 failed on the merged commit.
- GitHub Pages build and deployment: successful on the merged commit.
- GitGuardian: no secrets detected in the security-hardening pull request.
- A live remote n8n instance was not available for end-to-end DNS pinning/deployment verification.
- Render deployment status was not independently verified in this pass.

### Still requires owner testing or product decisions

- Test the new build in the hosted Render dashboard after Render finishes deploying the merge commit.
- Test imported JSON validation, review confirmation, and deployment.
- Test the Companion URL guard using only the default loopback address.
- Test remote connection and deployment with a dedicated HTTPS n8n test instance.
- Test at least one external integration using a dedicated test account and non-sensitive sample data.
- Production multi-user SaaS blockers remain: individual accounts, per-user authorization and tenant isolation, encrypted credential storage, device-specific pairing/revocation, durable storage, rate limiting/abuse controls, monitoring, backups, legal/privacy review, and n8n licensing review.


## Quality and recovery pass — 17 December 2026

Merged changes in this pass:

- Clarified Website Builder connection status: pairing and webhook configuration are checked during connection; actual webhook reachability is tested when generation starts. The connection check does not trigger an AI workflow.
- Added version 1 workflow-library backup restoration. Imports require Companion pairing, validate all records before writing, allow up to 100 workflows, create fresh local IDs, and do not overwrite existing entries or restore deployed-state markers.
- Added advisory validation warnings for built-in n8n nodes that can run host commands, access host files, or execute custom JavaScript. Warnings do not replace a manual review or identify every potentially risky node.

Verification:
- PR #17 merged after CI passed.
- PR #18 merged after CI passed: 31 tests passed, 0 failed.
- PR #19 merged after CI passed: 32 tests passed, 0 failed.
- GitHub Actions JavaScript syntax checks passed for the merged changes.
- npm audit during CI reported 0 vulnerabilities in the installed dependency tree.

Still requires owner testing:
- Test workflow backup export and restore between two local library directories on Windows.
- Confirm the new warning messages appear in the hosted Automation Builder before deployment.
- Test Website Factory generation against the owner's live n8n instance and configured model credential.
- Recheck Render deployment and the Windows one-click launcher on the actual owner machine.
