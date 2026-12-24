import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const HERE = dirname(fileURLToPath(import.meta.url));
const ENV = join(HERE, "..", ".env");
if (existsSync(ENV)) {
    for (const line of readFileSync(ENV, "utf8").split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (!m || m[1] in process.env)
            continue;
        process.env[m[1]] = m[2].replace(/^['\"]|['\"]$/g, "");
    }
}
import crypto from "node:crypto";
import { validateLocalInstanceUrl, testN8nConnection, createN8nWorkflow } from "../server/n8n-client.js";
import { toN8nCreatePayload } from "../server/workflow.js";
import { generateWorkflow, generateWebsite } from "./generator-client.js";
import { createWorkflowStore } from "./workflow-store.js";
const PORT = Number(process.env.COMPANION_PORT || 4317);
const TOKEN = process.env.COMPANION_TOKEN || "";
const N8N_URL = process.env.LOCAL_N8N_URL || "http://127.0.0.1:5678";
const API_KEY = process.env.LOCAL_N8N_API_KEY || "";
const GENERATOR_WEBHOOK_URL = process.env.GENERATOR_WEBHOOK_URL || "";
const GENERATOR_WEBHOOK_SECRET = process.env.GENERATOR_WEBHOOK_SECRET || "";
const WEBSITE_GENERATOR_WEBHOOK_URL = process.env.WEBSITE_GENERATOR_WEBHOOK_URL || "";
const workflowStore = createWorkflowStore(process.env.KONTROLLED_WORKFLOW_DIR || join(HERE, "..", "data", "workflows"));
const DEFAULT_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3001", "http://127.0.0.1:3001"];
const CONFIGURED_ORIGINS = (process.env.KONTROLLED_APP_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
const ALLOWED_ORIGINS = new Set([...DEFAULT_ORIGINS, ...CONFIGURED_ORIGINS]);
function reply(res, status, data) { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": res.allowedOrigin || "null", "Vary": "Origin", "Access-Control-Allow-Headers": "Content-Type, X-Companion-Token", "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS", "X-Content-Type-Options": "nosniff" }); res.end(JSON.stringify(data)); }
function same(a, b) { if (!a || !b)
    return false; const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); }
class RequestBodyError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.name = "RequestBodyError";
        this.statusCode = statusCode;
    }
}
function body(req, maxBytes = 1_500_000) {
    return new Promise((resolve, reject) => {
        const declaredLength = Number(req.headers["content-length"]);
        if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
            reject(new RequestBodyError("Request body is too large.", 413));
            return;
        }

        const chunks = [];
        let size = 0;
        let tooLarge = false;

        req.on("data", chunk => {
            if (tooLarge) return;
            size += chunk.length;
            if (size > maxBytes) {
                tooLarge = true;
                chunks.length = 0;
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => {
            if (tooLarge) {
                reject(new RequestBodyError("Request body is too large.", 413));
                return;
            }
            try {
                const raw = Buffer.concat(chunks).toString("utf8");
                resolve(raw ? JSON.parse(raw) : {});
            } catch {
                reject(new RequestBodyError("Invalid JSON.", 400));
            }
        });
        req.on("error", reject);
    });
}
const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && !ALLOWED_ORIGINS.has(origin))
        return reply(res, 403, { error: "Origin is not allowed." });
    res.allowedOrigin = origin;
    if (req.method === "OPTIONS")
        return reply(res, 204, {});
    try {
        const url = new URL(req.url, "http://127.0.0.1");
        if (req.method === "GET" && url.pathname === "/health")
            return reply(res, 200, { ok: true, service: "kontrolled-local-companion", n8nConfigured: !!API_KEY });
        if (!TOKEN || !same(req.headers["x-companion-token"], TOKEN))
            return reply(res, 401, { error: "Companion token missing or incorrect." });
        if (req.method === "GET" && url.pathname === "/workflows") return reply(res, 200, { workflows: await workflowStore.list() });
        if (req.method === "POST" && url.pathname === "/workflows") {
            const record = await workflowStore.save(await body(req));
            return reply(res, 201, { workflow: { id: record.id, name: record.name, description: record.description, createdAt: record.createdAt, updatedAt: record.updatedAt, version: record.version } });
        }
        if (req.method === "POST" && url.pathname === "/workflows/import") {
            const imported = await workflowStore.importBackup(await body(req));
            return reply(res, 201, { imported: imported.length, workflows: imported.map(record => ({ id: record.id, name: record.name, version: record.version })) });
        }
        const workflowMatch = url.pathname.match(/^\/workflows\/([a-f0-9-]{36})$/i);
        if (workflowMatch && req.method === "GET") {
            const record = await workflowStore.get(workflowMatch[1]);
            return record ? reply(res, 200, { workflow: record }) : reply(res, 404, { error: "Workflow was not found." });
        }
        if (workflowMatch && req.method === "PUT") {
            const record = await workflowStore.update(workflowMatch[1], await body(req));
            return record ? reply(res, 200, { workflow: record }) : reply(res, 404, { error: "Workflow was not found." });
        }
        if (workflowMatch && req.method === "DELETE") {
            const removed = await workflowStore.remove(workflowMatch[1]);
            return removed ? reply(res, 200, { deleted: true }) : reply(res, 404, { error: "Workflow was not found." });
        }
        const deployMatch = url.pathname.match(/^\/workflows\/([a-f0-9-]{36})\/deploy$/i);
        if (deployMatch && req.method === "POST") {
            if (!API_KEY) return reply(res, 503, { error: "Set LOCAL_N8N_API_KEY in your local .env file first." });
            const record = await workflowStore.get(deployMatch[1]);
            if (!record) return reply(res, 404, { error: "Workflow was not found." });
            const payload = toN8nCreatePayload(record.workflow);
            const created = await createN8nWorkflow(validateLocalInstanceUrl(N8N_URL), API_KEY, payload);
            const workflowId = created.id || created.data?.id || null;
            await workflowStore.markDeployed(record.id, workflowId);
            return reply(res, 201, { deployed: true, workflowId, workflowName: created.name || payload.name, editorUrl: validateLocalInstanceUrl(N8N_URL), active: false, message: "Saved workflow installed locally and left inactive for review." });
        }
        if (req.method === "POST" && url.pathname === "/generate") {
            if (!GENERATOR_WEBHOOK_URL)
                return reply(res, 503, { error: "Set GENERATOR_WEBHOOK_URL in your local .env file to the AI Workflow Factory Production URL." });
            const input = await body(req);
            const result = await generateWorkflow(GENERATOR_WEBHOOK_URL, GENERATOR_WEBHOOK_SECRET, input.prompt);
            return reply(res, 200, result);
        }
        if (req.method === "POST" && url.pathname === "/connect") {
            if (!API_KEY)
                return reply(res, 503, { error: "Set LOCAL_N8N_API_KEY in your local .env file first." });
            const localUrl = validateLocalInstanceUrl(N8N_URL);
            const result = await testN8nConnection(localUrl, API_KEY, { allowLocal: true });
            return reply(res, 200, { connected: true, ...result, message: "Your local n8n instance is reachable." });
        }
        if (req.method === "POST" && url.pathname === "/deploy") {
            if (!API_KEY)
                return reply(res, 503, { error: "Set LOCAL_N8N_API_KEY in your local .env file first." });
            const input = await body(req);
            const workflow = toN8nCreatePayload(input.workflow);
            const created = await createN8nWorkflow(validateLocalInstanceUrl(N8N_URL), API_KEY, workflow);
            return reply(res, 201, { deployed: true, workflowId: created.id || created.data?.id || null, workflowName: created.name || workflow.name, editorUrl: validateLocalInstanceUrl(N8N_URL), active: false, message: "Workflow installed locally. Review it and activate it in n8n when ready." });
        }
        if (req.method === "POST" && url.pathname === "/website/connect") {
            if (!WEBSITE_GENERATOR_WEBHOOK_URL)
                return reply(res, 503, { error: "Set WEBSITE_GENERATOR_WEBHOOK_URL in your local .env file to the Website Factory Production URL." });
            return reply(res, 200, { connected: true, message: "Local Companion paired. Website Factory URL is configured; live webhook reachability will be checked when you generate." });
        }
        if (req.method === "POST" && url.pathname === "/generate/website") {
            if (!WEBSITE_GENERATOR_WEBHOOK_URL)
                return reply(res, 503, { error: "Set WEBSITE_GENERATOR_WEBHOOK_URL in your local .env file to the Website Factory Production URL." });
            const input = await body(req);
            const result = await generateWebsite(WEBSITE_GENERATOR_WEBHOOK_URL, GENERATOR_WEBHOOK_SECRET, input.prompt);
            return reply(res, 200, result);
        }
        return reply(res, 404, { error: "Companion route not found." });
    }
    catch (error) {
        const message = String(error.message || "Unexpected error").slice(0, 300);
        const status = error instanceof RequestBodyError ? error.statusCode : /8–6,000|must be valid|too large|invalid JSON|supported Kontrolled|at most 100|Backup workflow|valid n8n workflow/i.test(message) ? 400 : /not configured|Set .*GENERATOR_WEBHOOK/i.test(message) ? 503 : 502;
        return reply(res, status, { error: message });
    }
});
server.listen(PORT, "127.0.0.1", () => console.log(`Kontrolled Companion listening at http://127.0.0.1:${PORT}`));
