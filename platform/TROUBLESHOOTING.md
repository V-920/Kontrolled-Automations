# Kontrolled troubleshooting

Use this guide for the controlled development MVP. Do not share tokens, API keys, private webhook URLs or customer data when asking for help.

## Dashboard does not load

1. Confirm you are using the exact dashboard URL supplied by the project owner.
2. Refresh once; the Render free service may need time to wake from an idle period.
3. Check the project's public status/health information and ask the owner to inspect Render deploy events and logs if it remains unavailable.
4. Do not attempt to access the n8n editor or backend environment variables to diagnose a dashboard issue.

## Backend access token is rejected

- Check that the token was copied exactly, without leading/trailing spaces.
- Ask the owner to confirm the current `KONTROLLED_ACCESS_TOKEN` in Render.
- If the owner rotates the token, old sessions must use the replacement.
- Never send the token in a bug report or screenshot.

## Companion does not connect

1. Confirm the Companion is running on the same computer as the browser.
2. Check that it is bound to the expected loopback address and port, normally `http://127.0.0.1:4317`.
3. Confirm `COMPANION_TOKEN` is configured in the local `platform/.env` and matches the pairing token entered in the dashboard.
4. Confirm `KONTROLLED_APP_ORIGINS` contains the exact dashboard origin (scheme + hostname + optional port; no path or trailing slash).
5. Restart the Companion after changing `.env`.
6. If the browser asks for local-network permission, allow it for the trusted dashboard.
7. Do not expose the Companion port to the public internet.

## n8n is unavailable

1. Confirm Docker Desktop is running.
2. Confirm the local n8n container is running and healthy.
3. Open the local n8n editor at `http://127.0.0.1:5678`.
4. Confirm owner setup is complete.
5. If the local API connection fails, create/check the n8n API key and update `LOCAL_N8N_API_KEY` in the private local `.env`.
6. Restart the Companion after changing the environment.

## Automation generation fails

1. Confirm the Automation Factory workflow is imported and active in the same n8n instance used by the local Companion.
2. Copy the Production URL from the n8n Webhook node into `GENERATOR_WEBHOOK_URL` in local `platform/.env`.
3. If the workflow checks a header credential, confirm its value matches `GENERATOR_WEBHOOK_SECRET`.
4. Confirm the model credential and selected model are valid inside n8n.
5. Check the n8n execution log for the failed run.
6. Restart the Companion after environment changes.

The Render backend cannot reach your computer's `localhost`. For the hosted dashboard + local n8n arrangement, generation must flow through the local Companion.

## Website generation fails

- Website generation uses a separate Website Factory. The Automation Factory does not generate websites.
- Confirm `WEBSITE_GENERATOR_WEBHOOK_URL` points to the Website Factory Production URL.
- Confirm the workflow returns JSON containing a non-empty `html` string.
- If header authentication is configured, match it to `GENERATOR_WEBHOOK_SECRET`.
- Check the n8n execution log and restart the Companion after local environment changes.

## Validation or deployment fails

- Fix validation errors before deployment.
- Review warnings; they are advisory and not a complete security scan.
- Confirm the destination n8n version/API is compatible and reachable.
- Remote n8n destinations must use HTTPS and pass public-address checks.
- A successful deployment creates an inactive workflow. Open n8n, inspect it, configure credentials, test it and activate manually only when safe.

## Workflow library appears empty

- The library is local to the Companion computer; it is not cloud-synced.
- Confirm the Companion is running with the expected `KONTROLLED_WORKFLOW_DIR`.
- Do not delete the local data folder while troubleshooting.
- Export a backup before moving or restoring library data.

## Collecting useful diagnostics safely

Provide:
- The exact action and steps immediately before the error.
- Expected and actual behavior.
- Browser/OS/Node.js/n8n versions.
- Whether the backend, Companion and n8n were running.
- The exact error text after removing secrets and private URLs.

Do not provide:
- Access tokens, Companion tokens, n8n API keys, generator secrets or encryption keys.
- Private webhook URLs, credentials, customer data or personal information.
- Full environment files or unredacted logs.
