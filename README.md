# Kontrolled Automations

Kontrolled is a project for building and deploying n8n automations, with a separate website-generation experience.

## Repository layout

- `index.html`, `style.css`, `script.js`, `kontrolled-k-mark.png` — original demo files, retained at the repository root.
- `platform/` — application backend, local Companion, browser interface, tests, and setup documentation.
- `workflows/` — importable n8n workflow exports.
- `render.yaml` — Render Blueprint for the hosted backend.

## Getting started

Read [the platform setup guide](platform/README.md) before running the application. For a hosted Render dashboard with n8n running locally, follow the [hosted dashboard + local Companion guide](platform/public/docs/local-setup.html). See the [demo readiness checklist](platform/DEMO-READINESS.md) and [MVP security review](platform/SECURITY-REVIEW.md) before inviting testers. Use the [bug report template](platform/BUG-REPORT-TEMPLATE.md) to report issues.

Requirements: Node.js 20.11 or newer. Copy `platform/.env.example` to `platform/.env`, fill in your own values, then run:

```bash
cd platform
npm install
npm start
```

To run the local n8n Companion in a second terminal:

```bash
cd platform
npm run companion
```

Never commit `.env`, API keys, access tokens, or other credentials. The example environment file contains placeholders only.

## Project status

This is a development MVP for controlled demonstrations, not an unrestricted public multi-customer SaaS. It currently uses shared-token access and does not provide production-grade user accounts, tenant isolation, or a credential vault. Do not enter production or sensitive customer credentials. Review and test every generated workflow before activating it in n8n. The hosted backend cannot directly reach n8n running on a user's computer; the local Companion handles local generation and deployment. Local automations run only while the user's computer and n8n service are available.
