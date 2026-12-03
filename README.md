# Kontrolled Automations

Kontrolled is a project for building and deploying n8n automations, with a separate website-generation experience.

## Repository layout

- `index.html`, `style.css`, `script.js`, `kontrolled-k-mark.png` — original demo files, retained at the repository root.
- `platform/` — application backend, local Companion, browser interface, tests, and setup documentation.
- `workflows/` — importable n8n workflow exports.
- `render.yaml` — Render Blueprint for the hosted backend.

## Getting started

Read [the platform setup guide](platform/README.md) before running the application.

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

This is a development MVP. Review generated workflows before activating them in n8n. The hosted backend cannot directly reach n8n running on a user's computer; the local Companion handles local generation and deployment.
