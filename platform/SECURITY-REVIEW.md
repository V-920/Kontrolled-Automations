# Kontrolled security review — 20 December 2026

This is an engineering review of the current development MVP, not a penetration test, certification, or approval for public multi-customer use.

## Controls currently implemented

### Hosted backend
- The backend access token is compared using a timing-safe comparison.
- Deployment and remote connection routes require the backend token.
- Workflow structure validation is read-only and intentionally does not require the deployment token; it accepts bounded JSON input and does not deploy or access credentials. It also displays advisory warnings for known host-command, host-file-access, and custom-code node types; those warnings are not exhaustive.
- Remote n8n connections require HTTPS, reject local/private/reserved destinations, resolve DNS before connecting, and pin the verified address for both connection testing and later deployment.
- The original remote hostname remains in use for TLS certificate verification.
- n8n API responses are size-limited and requests have a timeout.
- Newly created workflows are inactive.

### Local Companion
- The Companion binds to loopback (127.0.0.1) rather than a public interface.
- Mutating routes require the Companion pairing token.
- Browser origins are checked against the configured allowlist.
- Local n8n URLs are restricted to loopback.
- Generator responses are size-limited and generation has a timeout.

### Browser interface
- Workflow validation errors are shown before deployment.
- Imported and generated workflows require validation and an explicit review confirmation.
- Companion addresses are restricted to loopback URLs before the pairing token is sent.
- Website HTML previews run in a sandboxed iframe without script or same-origin permissions.

## Known limitations and launch blockers

- The backend still uses a shared access token, not individual user accounts or per-user authorization.
- Remote n8n API keys are held in process memory for up to 30 minutes. There is no production credential vault, per-user ownership model, or audit trail.
- The Companion uses a shared pairing token. There is no device registry, per-device revocation, or account-bound pairing.
- The public validation endpoint and token-check endpoint do not yet have a production-grade rate limiter or abuse controls.
- The app has no durable customer database, backup/recovery system, monitoring/alerting, or incident-response process.
- The generated workflow is structurally checked, not semantically proven safe. Validation warns about known host-command, host-file-access, and custom-code node types, but this is advisory and cannot identify every risky node or parameter. Users must inspect every node, configure credentials inside n8n, test with non-sensitive data, and activate manually.
- The website generator is a separate integration and is not supplied by the AI Workflow Factory.
- No independent penetration test or formal security assessment has been performed.
- Commercial launch requires review of n8n licensing/OEM terms, privacy obligations, and applicable legal requirements.

## Deployment configuration review — 20 December 2026

The connected Render account was inspected separately from this code review:

- The hosted n8n service's inbound network policy currently permits traffic from `0.0.0.0/0`. This confirms broad network reachability at the service layer; it does **not** establish whether the n8n editor is unauthenticated. Verify owner setup, strong n8n authentication, and webhook access before inviting testers.
- The hosted n8n container uses the mutable `n8nio/n8n:latest` image reference. A tested version should be pinned with a documented backup and rollback procedure.
- No live network policy, n8n image, environment variable, or persistent data was changed during this review.

These are owner-operated deployment tasks. Do not apply an IP restriction or image upgrade without validating legitimate webhook and owner access paths and confirming a restorable backup.

## Code-level review and hardening pass — 20 December 2026

Additional repository checks and changes in the launch-completion work:

- JSON API responses now include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, and a restrictive `Permissions-Policy`.
- Static responses include frame and permissions protections alongside the existing content security policy.
- The backend caps n8n generator webhook response bodies at 2.5 MB before parsing JSON. This is separate from the 2 MB generated-website HTML limit and the 1 MB n8n API response limit.
- Automated tests now cover malformed JSON, static path traversal, HEAD responses, security headers, separate factory proxying, invalid generated workflows, missing/oversized website output, upstream HTTP failures, and oversized upstream responses.

Remaining code-level limitations identified:

- The public read-only workflow validation endpoint and access-token check endpoint do not have a distributed rate limiter. A production rate limiter must use the trusted deployment/proxy client identity; blindly trusting arbitrary `X-Forwarded-For` values or rate-limiting Render's shared proxy address would be unsafe or disruptive.
- Backend connection records and remote n8n API keys remain in process memory for up to 30 minutes. This is not durable, tenant-isolated credential storage and is unsuitable for a public multi-user service.
- The in-memory connection map is process-local and has no cross-instance coordination or audit trail.
- Static and API security headers are defense-in-depth; they do not replace authentication, authorization, input validation, secure deployment configuration or a penetration test.
- No external penetration test, dependency supply-chain review, or live production attack simulation has been performed.

The response-size limit and headers reduce specific risks but do not make the current shared-token MVP safe for unrestricted public access.

## Safe demo rules

1. Keep access limited to people explicitly invited by the project owner.
2. Do not ask testers for production credentials, customer data, or sensitive personal information.
3. Use a dedicated test workspace and non-sensitive sample data.
4. Never paste access tokens, API keys, passwords, or encryption keys into bug reports or chat.
5. Keep n8n editor, local API, Docker socket, and Companion port off the public internet.
6. Review every generated workflow before activating it.

## Re-check after changes

- Run npm ci and npm test from platform/.
- Test remote connection and deployment against a dedicated HTTPS n8n test instance.
- Test local pairing, generation, validation, and deployment with the Companion.
- Verify invalid workflows remain blocked and imported JSON can be reviewed and deployed.
- Revisit this document whenever authentication, connection storage, or network access changes.

## Client IP trust review — 20 December 2026

Rate limiting for public read-only endpoints remains deferred until the client identity source is demonstrably trustworthy.

- Render's current [DDoS guidance](https://render.com/articles/how-render-handles-ddos-attacks) says inbound traffic to Render web services passes through Cloudflare and Render load balancers, and recommends reading `X-Forwarded-For` rather than the socket peer address.
- Cloudflare's current [HTTP header guidance](https://developers.cloudflare.com/fundamentals/reference/http-headers/) explains that `X-Forwarded-For` can contain caller-supplied proxy entries. It recommends `CF-Connecting-IP` for a single client-IP value, but explicitly requires an authenticated Cloudflare-to-origin connection before visitor-IP headers are used for security decisions.
- The inspected Render service configuration does not expose an application-level origin-authentication mechanism or a complete sanitization contract for the forwarded-header chain. The fact that the service is behind Render's edge is not enough evidence to invent a trust rule in application code.

Do not trust the leftmost `X-Forwarded-For` entry, an arbitrary caller-provided forwarding header, or the shared socket peer address as a unique client identity. Confirm the trusted header and origin-path guarantees with Render for this service, or put the backend behind an origin-authenticated proxy whose trust boundary is explicitly controlled.

The current Render backend runs one instance, so an in-memory limiter could provide only a process-local MVP mitigation after identity trust is confirmed. It would not share counters across instances and must be replaced or backed by a shared store before scaling out. Never key limits or logs on raw access tokens, API keys, or other secrets.


## Live Render re-check — 29 December 2026

A read-only inspection of the hosted `kontrolled-n8n` service found an additional persistence risk:

- Render's service configuration reports the n8n service is on the Free plan and uses the mutable image reference `docker.io/n8nio/n8n:latest`.
- The directly configured environment-variable name list did not include `N8N_ENCRYPTION_KEY`. Render's listing omits variables inherited from linked environment groups, so this list alone is not conclusive.
- The live n8n startup log is conclusive for that startup: `No encryption key found - Auto-generating and saving to: /home/node/.n8n/config`.
- The service's directly configured inbound allowlist permits `0.0.0.0/0`.
- The service is configured to use Postgres for its database.

Render documents that Free web services have an ephemeral filesystem, lose local filesystem changes on redeploy, restart, or spin-down, and cannot attach persistent disks. Because n8n wrote its automatically generated encryption key to `/home/node/.n8n/config`, the current arrangement risks losing the key while retaining credential records in Postgres. If the key is lost, saved credentials may no longer be decryptable.

**Do not restart, redeploy, change the image, or alter storage until the currently active encryption key and a recovery path have been confirmed.** Do not publish or send the key. Verify any linked Render environment groups, preserve the currently active key securely, and test backup restoration and credential decryption in an isolated instance before making infrastructure changes.

Tracking issue: [#42 — Preserve hosted n8n encryption key before next restart](https://github.com/V-920/Kontrolled-Automations/issues/42).

This finding is based on Render configuration metadata and the startup log. No key value, database contents, credentials, or production data were read or changed.

References:
- [Render Free instance limitations](https://render.com/docs/free)
- [Render persistent disks](https://render.com/docs/disks)
- [Render n8n deployment guide](https://render.com/docs/deploy-n8n)
