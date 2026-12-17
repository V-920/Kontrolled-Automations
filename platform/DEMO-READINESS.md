# Kontrolled demo readiness checklist

This checklist is for a controlled demo/beta using the current development MVP. It is not a production SaaS security certification.

## Current architecture

- GitHub Pages hosts the public marketing landing page.
- Render hosts the Kontrolled Node.js backend and application UI.
- The local Kontrolled Companion runs on the tester's computer.
- The Companion connects to that computer's n8n instance and AI Workflow Factory.
- The Website Builder requires a separate n8n webhook; the supplied AI Workflow Factory does not provide it.

## Owner checks before inviting testers

### Hosted service
- [ ] GitHub Pages landing page loads over HTTPS.
- [ ] Render service reports healthy at `/api/health`.
- [ ] Render deploy uses the `platform/` root directory.
- [ ] Render has a generated `KONTROLLED_ACCESS_TOKEN`.
- [ ] No local n8n API key, Companion token, generator secret, or encryption key is configured in Render.
- [ ] Render cold-start delay is explained to testers.

### Local setup
- [ ] Node.js 20.11+ and Docker are installed.
- [ ] n8n opens at `http://127.0.0.1:5678`.
- [ ] n8n owner setup is complete and a local API key exists.
- [ ] AI Workflow Factory is imported, configured with a working model credential, and active.
- [ ] `GENERATOR_WEBHOOK_URL` uses the n8n Production URL.
- [ ] `LOCAL_N8N_API_KEY`, `COMPANION_TOKEN`, and optional generator secret are stored only in ignored `platform/.env`.
- [ ] `KONTROLLED_APP_ORIGINS` exactly matches the hosted dashboard origin (scheme + hostname + optional port; no path or trailing slash).
- [ ] Companion has been restarted after any `.env` changes.
- [ ] Browser permission for local-network access is allowed if prompted.

### Automation smoke test
- [ ] Connect the Companion from the hosted dashboard.
- [ ] Generate a simple manual-trigger workflow.
- [ ] Review generated JSON and setup checklist.
- [ ] Validate the workflow.
- [ ] Deploy it locally, confirm a new tab opens to the configured local n8n editor, and confirm the workflow appears inactive.
- [ ] Inspect every node and connection.
- [ ] Test only with non-sensitive sample data and a test workspace.
- [ ] Configure required credentials inside n8n.
- [ ] Activate only after manual review and successful testing.
- [ ] Deploy to a connected remote n8n instance and confirm a new tab opens to that instance after successful deployment.
- [ ] Test one workflow with an external integration using a dedicated test account.

### Security and workflow review checks
- [ ] Remote n8n connection and deployment use the same verified public DNS address for the temporary connection.
- [ ] Remote HTTPS certificate validation still uses the requested hostname.
- [ ] A reserved or private IP address is rejected as a remote n8n destination.
- [ ] A non-loopback Companion address is rejected before the pairing token is sent.
- [ ] Imported workflow JSON can be validated, explicitly reviewed, and deployed.
- [ ] Editing a workflow after review clears the review confirmation.\n- [ ] Host-command, host-file-access and custom-code nodes display advisory warnings; manually inspect their parameters and code.\n- [ ] Export a workflow-library backup and restore it into a separate test library; confirm existing entries are not overwritten and restored entries are not marked deployed.

### Failure-path checks
- [ ] Wrong backend token produces a clear access error.
- [ ] Wrong Companion token produces a clear pairing error.
- [ ] Stopped Companion produces a clear connection error.
- [ ] Stopped n8n produces a useful connection/deployment error.
- [ ] Invalid workflow JSON is rejected without deployment.
- [ ] Missing generator webhook is reported clearly.
- [ ] Generation timeout is reported clearly.
- [ ] A workflow requiring credentials is clearly identified as requiring setup in n8n.

### Demo boundaries
- [ ] Tell testers this is a development MVP with shared-token access, not customer accounts.
- [ ] Do not invite the general public to enter personal or production credentials.
- [ ] Do not store customer data or secrets in the current app.
- [ ] Do not promise 24/7 execution from a local n8n instance.
- [ ] Do not expose n8n editor, local API, Docker socket, or Companion port to the public internet.
- [ ] Explain that local schedules require the computer and Docker service to remain running.
- [ ] Explain that generated workflows are created inactive and must be reviewed.

## Not launch-ready for public multi-customer SaaS

The current MVP still needs real authentication, per-user authorization and tenant isolation, encrypted persistent credential storage, device-specific pairing and revocation, durable storage, monitoring, abuse protection, backup/recovery, billing, privacy/terms review, and an n8n licensing review.
