# Kontrolled Automations

[![Platform CI](https://github.com/V-920/Kontrolled-Automations/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/V-920/Kontrolled-Automations/actions/workflows/ci.yml)
[![GitHub Pages](https://img.shields.io/badge/demo-GitHub%20Pages-blue)](https://v-920.github.io/Kontrolled-Automations/)

**Kontrolled is an early-stage n8n workflow builder and deployment tool.** It is designed to help users create automation workflows from prompts, validate and review the resulting workflow, then deploy it to an n8n instance.

- **Live project page:** https://v-920.github.io/Kontrolled-Automations/
- **Repository:** https://github.com/V-920/Kontrolled-Automations

> **Project status:** Development MVP for controlled demos and testing. It is not yet a production-ready, multi-customer SaaS. Read the limitations and security notes below before using it.

## What it does

The current platform is built around this workflow:

1. Enter a description of the automation you want to build.
2. Generate or import an n8n workflow.
3. Validate the workflow structure.
4. Review the nodes, connections, and configuration.
5. Deploy the reviewed workflow to your connected n8n instance.
6. Configure any required service credentials in n8n, then test the workflow before activating it.

Kontrolled can also include a separate website-generation experience. That feature requires its own configured n8n workflow; the AI Workflow Factory is for generating n8n automation workflows and does not automatically provide website generation.

## How the system works

The project uses separate components:

| Component | Responsibility |
| --- | --- |
| GitHub Pages | Hosts the public project landing page. |
| Render backend | Hosts the dashboard's backend services. |
| Browser dashboard | Provides the workflow-building interface. |
| Local Kontrolled Companion | Connects the hosted dashboard to n8n running on your computer. |
| Local n8n | Runs and manages your workflows. |

The hosted backend cannot directly connect to n8n running on your computer. The local Companion provides that connection. Local workflows and schedules only run while your computer and the required services, including n8n, are running.

## Getting started

### Requirements

- Node.js 20.11 or newer
- npm
- A configured n8n instance for workflow generation and deployment
- The required environment values for the component you are running

### Run the platform locally

1. Clone this repository and open a terminal in the project folder.
2. Enter the platform directory.
3. Copy the example environment file and add your own configuration.
4. Install dependencies and start the platform.

```bash
git clone https://github.com/V-920/Kontrolled-Automations.git
cd Kontrolled-Automations/platform
cp .env.example .env
npm ci
npm start
```

On Windows PowerShell, use this to copy the example environment file:

```powershell
Copy-Item .env.example .env
```

Edit `.env` locally with the values required by the [platform setup guide](platform/README.md). Do not paste secrets into source code, commit them, or share them in screenshots or bug reports.

### Run the local Companion

Open a second terminal:

```bash
cd platform
npm run companion
```

For the hosted dashboard + local n8n setup, follow the [hosted dashboard and local Companion guide](platform/public/docs/local-setup.html). The Companion should remain bound to loopback; do not expose its port directly to the public internet.

## Testing

From the `platform/` directory:

```bash
npm ci
npm test
```

The GitHub Actions CI workflow also runs JavaScript syntax checks and the automated test suite on repository updates.

## Repository layout

| Path | Contents |
| --- | --- |
| `platform/` | Backend, local Companion, browser dashboard, tests, and setup documentation. |
| `workflows/` | Importable n8n workflow exports. |
| `index.html`, `style.css`, `script.js` | Original demo website files retained at the repository root. |
| `kontrolled-k-mark.png` | Project graphic asset. |
| `render.yaml` | Render Blueprint for the hosted backend. |

## Important security and MVP limitations

- This is a development MVP, not an unrestricted public service or production-ready multi-tenant SaaS.
- Access currently relies on shared-token protection. Production-grade user accounts, tenant isolation, and a credential vault are not implemented.
- Do not use production credentials, sensitive customer information, or important business data during demos and testing.
- Configure third-party API credentials directly in n8n. Kontrolled does not automatically sign in to external services or create those credentials for you.
- Review every generated or imported workflow before deployment. Test it with non-sensitive sample data and keep it inactive until you have checked its behavior.
- Keep n8n, the Companion, API keys, access tokens, and the Docker socket private. Never expose local service ports directly to the public internet.
- Remote n8n connections must use HTTPS and pass the platform's network-address validation.
- Local workflows and schedules stop when the computer or n8n service is offline. Public webhook use requires an appropriately reachable endpoint.

See the [MVP security review](platform/SECURITY-REVIEW.md) and [demo readiness checklist](platform/DEMO-READINESS.md) for more detail.

## Documentation and support

- [Platform setup and development guide](platform/README.md)
- [Hosted dashboard + local Companion setup](platform/public/docs/local-setup.html)
- [Demo readiness checklist](platform/DEMO-READINESS.md)
- [Launch readiness plan and release gates](LAUNCH-PLAN.md)
- [Security review](platform/SECURITY-REVIEW.md)
- [Controlled MVP release runbook](platform/RELEASE-RUNBOOK.md)
- [Invited tester quickstart](platform/TESTER-QUICKSTART.md)
- [Troubleshooting guide](platform/TROUBLESHOOTING.md)
- [Upgrade and rollback runbook](platform/UPGRADE-ROLLBACK.md)
- [Release notes draft](platform/RELEASE-NOTES.md)
- [Tester feedback workflow](platform/TESTER-FEEDBACK.md)
- [Bug report template](platform/BUG-REPORT-TEMPLATE.md)

When reporting a bug, include the steps to reproduce it, the expected result, and the actual result. Remove tokens, API keys, passwords, private URLs, and personal data from logs before sharing them.

## Contributing

Changes should include appropriate tests and documentation. Run the test suite before submitting a pull request. Do not commit local environment files, credentials, generated secrets, or private n8n data.

## Local workflow library and Windows launcher

Kontrolled includes a local-first workflow library and Windows one-click startup scripts. See [platform README](platform/README.md#local-workflow-library-and-windows-one-click-startup) and the [local setup guide](platform/public/docs/local-setup.html). Run `platform/scripts/Install-Kontrolled-Shortcut.ps1` once after local setup to create a desktop shortcut.


## Windows desktop shortcut

The repository contains the launcher scripts, but the actual `Kontrolled.lnk` shortcut is created on your Windows PC only when you run the installer once. After cloning the repo and completing the local `platform/.env` setup, open PowerShell in the repository root and run:

```powershell
Set-ExecutionPolicy -ExecutionPolicy Bypass -Scope Process
.\platform\scripts\Install-Kontrolled-Shortcut.ps1
```

The installer places **Kontrolled** on your Desktop. Opening it runs `Start-Kontrolled.ps1` with its PowerShell window hidden. It checks Docker and Node.js, starts Docker Desktop minimized if needed, starts local n8n, launches the Companion as a hidden background process, waits for both services, and opens the hosted Automation Builder. Startup logs are saved under `%LOCALAPPDATA%\\Kontrolled\\logs`; failures show a Windows dialog with the log location. The installer also creates a Windows `.ico` from the repository's `kontrolled-k-mark.png` (the same K mark used on the website) and assigns it to the shortcut. Docker Desktop and Node.js must already be installed; the shortcut does not install or configure them. If startup fails, read the PowerShell error and check Docker Desktop before retrying.

## Interactive landing-page demo

The landing page includes an interactive, illustrative workflow preview. Select an example to switch the plain-language request and its proposed steps. This preview runs entirely in the browser: it does not call n8n, create workflows, connect accounts, or deploy anything. Use **Open Automation Builder** to create a real workflow.


## Windows desktop application

The Windows release is a single `Kontrolled.exe`. Run it once to install Kontrolled, create the desktop shortcut, and start the local services. The same executable is then used for launcher and app update checks and every subsequent launch; there is no separate setup executable or second launcher. Each launch checks GitHub for updated launcher and app files, preserves the local `platform/.env`, then starts n8n and the local Companion before opening the Automation Builder. Docker commands use Docker Desktop's bundled `docker.exe` directly rather than a potentially conflicting Windows System32 shim.

The desktop shortcut points directly to `%LOCALAPPDATA%\\Kontrolled\\Kontrolled.exe`. Logs are saved under `%LOCALAPPDATA%\\Kontrolled\\logs`. The launcher creates its icon from the repository's `kontrolled-k-mark.png`.
