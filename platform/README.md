# Kontrolled — Automation + Website Builder

Kontrolled provides two separate creation experiences:

1. **Automation Builder** — sends a prompt to the user's n8n AI Workflow Factory, validates the returned workflow, and deploys it inactive to either a remote n8n instance or local n8n through the Kontrolled Companion.
2. **Website Builder** — sends a website brief to a separate n8n webhook and supports sandbox preview and HTML download.

n8n remains the only automation engine. Kontrolled does not execute workflows.

## Requirements

- Node.js 20.11+
- n8n instance with public API enabled
- For local deployment: Docker Compose and a local n8n API key

## Run the Kontrolled backend

Only `.env.example` is included. Create your private `.env` by copying that file, then generate unique values for `KONTROLLED_ACCESS_TOKEN`, `COMPANION_TOKEN`, and `N8N_ENCRYPTION_KEY`. Never commit `.env`. The default generator URL assumes n8n runs on the same computer as the backend; see the architecture note below before deploying the backend to Render. Paste the access token into the Automation Builder's Developer access settings. Add your n8n API key to `LOCAL_N8N_API_KEY` only if you use the local Companion deployment feature.

```bash
npm start
```

Open http://127.0.0.1:3000.

For local development, the UI's **Developer access settings** accepts `KONTROLLED_ACCESS_TOKEN`. This is a temporary shared-token gate, not customer authentication. Do not expose this MVP as a public multi-user service.

## Configure the AI Workflow Factory

1. Import `AI-Workflow-Factory-Kontrolled-API.json` into your n8n instance. This is the supplied factory with its successful response adjusted to preserve the `workflow`, `requirements`, and `implementationSummary` fields. Your original factory export remains unchanged outside this project.
2. Configure its Google Gemini credentials and confirm the selected Gemini model is available in your n8n installation.
3. Activate the workflow.
4. Set `GENERATOR_WEBHOOK_URL=http://127.0.0.1:5678/webhook/automation-factory` in the local `.env`. This is the n8n Production URL on the same computer, not a public URL. Set `GENERATOR_WEBHOOK_SECRET` only if your factory checks the `X-Kontrolled-Generator-Key` header.
5. Restart the local Kontrolled Companion after changing `.env`.

The backend accepts the factory's structured wrapper and derives a basic configuration manifest from node credential references and trigger nodes. This is a starting point: users still authorize app credentials inside their own n8n instance. Validation includes advisory warnings for built-in nodes that can run commands, access host files, or execute custom JavaScript. These warnings are not exhaustive and do not replace manual review. Factory validation is not a security audit or proof that a generated workflow is semantically correct.

## Website Builder

Set `WEBSITE_GENERATOR_WEBHOOK_URL` in the local `platform/.env` to a separate n8n Website Factory Production URL. The local Companion forwards the request and expects JSON containing an `html` string. Configure the n8n Header Auth credential to match `GENERATOR_WEBHOOK_SECRET` in the same local `.env`. The hosted Website Builder connects to the local Companion and does not ask Render to reach `localhost`. The supplied AI Workflow Factory generates workflows only; it is not the website generator. The Website Factory webhook accepts `{ "prompt": "...", "request_type": "website", "source": "kontrolled" }` and returns JSON containing an `html` string.

## Remote n8n deployment

The Automation Builder accepts an HTTPS n8n instance URL and API key. The API key is sent to the backend and kept in process memory for up to 30 minutes in this development build. Workflow creation uses the n8n public API and creates workflows inactive. The connection store is volatile and is not a production credential vault.

## Local n8n deployment

1. Copy `.env.example` to `.env`; configure a unique `N8N_ENCRYPTION_KEY` before using this setup.
2. Run `docker compose up -d` to start n8n on loopback port 5678.
3. Complete n8n's owner setup, create an n8n API key, import the supplied AI Workflow Factory JSON, configure Gemini credentials and activate the factory.
4. Set `LOCAL_N8N_API_KEY`, a unique `COMPANION_TOKEN`, and `GENERATOR_WEBHOOK_URL` (the factory's Production URL) in `.env`.
5. Start the Kontrolled backend with `npm start` if it is not already running.
6. In another terminal, run `npm run companion`.
7. Open the Automation Builder, enter the backend access token and Companion pairing token, then select **Connect local companion**. This enables AI generation and local deployment.
8. Generate a workflow, inspect its JSON and setup checklist, validate it, then confirm review before deploying. The Companion sends the prompt directly to local n8n; the Render backend is not asked to reach your computer.

Full instructions: `/docs/local-setup.html`.

Local scheduled workflows run only while the computer and Docker service are running. Public webhook triggers require a reachable endpoint. Do not expose the n8n editor, Docker socket or local API directly to the public internet.

## Render deployment (backend only)

A `render.yaml` Blueprint is included for the Node.js API. It binds to `0.0.0.0` in production and uses Render's injected `PORT`. Set `KONTROLLED_ACCESS_TOKEN` as a generated secret in Render. Do not copy local n8n API keys or the Companion token into the cloud backend unless a feature explicitly requires them.

**Architecture:** the Render backend serves the dashboard and validates workflows. The browser calls the local Companion for AI generation, Website Factory requests and local deployment. The Companion calls the local n8n Production webhook, so the Render service never needs access to your computer. Keep `GENERATOR_WEBHOOK_URL`, `GENERATOR_WEBHOOK_SECRET`, `LOCAL_N8N_API_KEY` and `COMPANION_TOKEN` in the local `.env`, not in Render. The Companion continues to bind to loopback only.

For the Companion, set `KONTROLLED_APP_ORIGINS` to the exact HTTPS origin of the hosted dashboard (scheme + hostname + optional port; no path, comma-separated if needed). The browser must be able to reach `http://127.0.0.1:4317`; use a supported modern browser and allow local-network access if prompted. The Companion validates the request origin, requires its pairing token, limits request and response sizes, and times out generation after 90 seconds.

## API endpoints

- `GET /api/health`
- `POST /api/access/check`
- `POST /api/generate` (legacy backend-side generation; use the local Companion flow for Render + local n8n)
- `POST /api/generate/website`
- `POST /api/workflows/validate`
- `POST /api/connections/test`
- `POST /api/deploy/remote`

Protected routes require `X-Kontrolled-Token: <KONTROLLED_ACCESS_TOKEN>`.

## Important MVP limitations

- Shared access token is for local development only; production needs real user authentication and per-user authorization.
- Remote connection credentials are held in server memory only; production needs encrypted persistent secret storage, audit logs, tenant isolation and revocation.
- Local companion uses a shared pairing token and loopback binding. Treat it as a single-user local bridge; production distribution needs device-specific pairing, token rotation and stronger request authorization.
- The Website Builder needs its own n8n generation workflow and is not supplied by the AI Workflow Factory file. Hosted generation requires the local Companion to be running and paired.
- Deployment creates inactive workflows. Credential creation, semantic testing and activation remain customer-controlled.
- Review n8n's current licensing and OEM terms for your intended commercial distribution model before launch.

## Code formatting

Install the development dependency once, then format the project consistently:

```bash
npm install
npm run format
npm run format:check
```

## Release and tester operations

- [Controlled MVP release runbook](RELEASE-RUNBOOK.md)
- [Invited tester quickstart](TESTER-QUICKSTART.md)
- [Troubleshooting guide](TROUBLESHOOTING.md)
- [Upgrade and rollback runbook](UPGRADE-ROLLBACK.md)
- [Release notes draft](RELEASE-NOTES.md)
- [Tester feedback workflow](TESTER-FEEDBACK.md)
- [Bug report template](BUG-REPORT-TEMPLATE.md)

## Security review

See [SECURITY-REVIEW.md](SECURITY-REVIEW.md) for implemented controls, code-review observations, known limitations, safe demo rules, and remaining launch blockers. This is an engineering review, not a penetration test or production security certification.

Workflow validation is intentionally read-only and does not require the shared deployment token. Remote connection and deployment routes remain protected.

## Tests

```bash
npm ci
npm test
```

## Local workflow library and Windows one-click startup

The local Companion owns a local-first workflow library at `platform/data/workflows` (override with `KONTROLLED_WORKFLOW_DIR`). The data directory is ignored by Git because it contains user-created workflow definitions. Use the Workflow Library page to export a private JSON backup and import a supported version 1 backup to restore workflows on another computer. Imports create new local entries and never overwrite existing workflows or restore deployed-state markers. Save generated workflows from the Automation Builder, browse them at `/workflow-library.html`, edit them back in the builder, and deploy saved copies to local n8n. Library routes require the Companion pairing token and are served by the loopback-bound Companion. Records are stored as local JSON with restrictive file permissions and atomic writes. App credentials remain inside n8n. Deployments remain inactive.

On Windows, after installing Docker Desktop and Node.js 20.11+ and cloning the repository, open PowerShell in the repository root and run. The launcher creates `platform/.env` automatically on first use with unique local tokens and an n8n encryption key, and never overwrites an existing file:

```powershell
Set-ExecutionPolicy -ExecutionPolicy Bypass -Scope Process
.\platform\scripts\Install-Kontrolled-Shortcut.ps1
```

This creates a desktop shortcut named **Kontrolled**. Opening it runs `Start-Kontrolled.ps1` with its PowerShell window hidden. It checks/starts Docker Desktop (minimized when launched), starts n8n in Docker, launches the Companion as a hidden background process, waits for both local health endpoints, and opens the hosted Automation Builder. Launcher output is written to `%LOCALAPPDATA%\Kontrolled\logs`; startup failures show a Windows error dialog with the log location. The installer builds the shortcut icon from the repository's `kontrolled-k-mark.png`, matching the K mark shown on the public website, and stores the generated `.ico` under `%LOCALAPPDATA%\\Kontrolled`. It does not install Docker or Node.js, create secrets, or configure n8n credentials. This is an initial PowerShell launcher, not a signed desktop installer. The actual `.lnk` file is created on the user's PC when the installer is run; it is not committed to the repository.


## Windows application

The Windows distribution is a single `Kontrolled.exe` that installs, checks for launcher and app updates, and starts Kontrolled. The desktop shortcut points to the same executable under `%LOCALAPPDATA%\\Kontrolled\\Kontrolled.exe`; there is no separate setup executable or PowerShell launcher shortcut. The launcher preserves the local `.env`, uses Docker Desktop's bundled `docker.exe` by absolute path, starts n8n and the local Companion, and opens the Automation Builder. Logs are written to `%LOCALAPPDATA%\\Kontrolled\\logs`.
