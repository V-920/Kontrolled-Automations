import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";

function listen(server) {
    return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

async function waitForHealth(url, child) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
        if (child.exitCode !== null) throw new Error("Companion process exited before becoming ready.");
        try {
            const response = await fetch(`${url}/health`);
            if (response.ok) return;
        } catch {
            // The child may still be starting.
        }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error("Companion did not become ready in time.");
}

test("Companion proxies generation only for paired, allowed-origin requests", async t => {
    const factory = createServer(async (req, res) => {
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const body = JSON.parse(raw);
        assert.equal(body.request_type, "automation");
        assert.equal(body.prompt, "Build a simple contact form workflow");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ workflow: { name: "Generated", nodes: [], connections: {} }, requirements: [] }));
    });
    const factoryPort = await listen(factory);
    const companionPort = await new Promise(resolve => {
        const probe = createServer();
        probe.listen(0, "127.0.0.1", () => {
            const port = probe.address().port;
            probe.close(() => resolve(port));
        });
    });
    const origin = "https://kontrolled.example";
    const child = spawn(process.execPath, ["companion/index.js"], {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        env: {
            ...process.env,
            COMPANION_PORT: String(companionPort),
            COMPANION_TOKEN: "test-companion-token",
            GENERATOR_WEBHOOK_URL: `http://127.0.0.1:${factoryPort}/factory`,
            KONTROLLED_APP_ORIGINS: origin,
            LOCAL_N8N_API_KEY: "",
        },
        stdio: "ignore",
    });
    t.after(async () => {
        child.kill();
        factory.close();
        await once(factory, "close").catch(() => {});
    });

    const base = `http://127.0.0.1:${companionPort}`;
    await waitForHealth(base, child);

    const denied = await fetch(`${base}/generate`, {
        method: "POST",
        headers: { Origin: "https://untrusted.example", "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" },
        body: JSON.stringify({ prompt: "Build a simple contact form workflow" }),
    });
    assert.equal(denied.status, 403);

    const unauthorized = await fetch(`${base}/generate`, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Build a simple contact form workflow" }),
    });
    assert.equal(unauthorized.status, 401);

    const oversized = await fetch(`${base}/generate`, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" },
        body: "x".repeat(1_500_001),
    });
    assert.equal(oversized.status, 400);
    assert.match((await oversized.json()).error, /too large/i);

    const response = await fetch(`${base}/generate`, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" },
        body: JSON.stringify({ prompt: "Build a simple contact form workflow" }),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    const data = await response.json();
    assert.equal(data.workflow.name, "Generated");
});


test("local deployment response includes the validated n8n editor URL", async t => {
    const n8n = createServer(async (req, res) => {
        if (req.method === "POST" && req.url === "/api/v1/workflows") {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            const workflow = JSON.parse(raw);
            res.writeHead(201, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ id: "workflow-123", name: workflow.name }));
            return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ data: [] }));
    });
    const n8nPort = 5678;
    await new Promise((resolve, reject) => {
        n8n.once("error", reject);
        n8n.listen(n8nPort, "127.0.0.1", resolve);
    });
    const companionPort = await new Promise(resolve => {
        const probe = createServer();
        probe.listen(0, "127.0.0.1", () => {
            const port = probe.address().port;
            probe.close(() => resolve(port));
        });
    });
    const editorUrl = `http://127.0.0.1:${n8nPort}`;
    const child = spawn(process.execPath, ["companion/index.js"], {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        env: {
            ...process.env,
            COMPANION_PORT: String(companionPort),
            COMPANION_TOKEN: "test-companion-token",
            LOCAL_N8N_URL: editorUrl,
            LOCAL_N8N_API_KEY: "test-local-n8n-api-key",
            GENERATOR_WEBHOOK_URL: "",
            KONTROLLED_APP_ORIGINS: "",
        },
        stdio: "ignore",
    });
    t.after(async () => {
        child.kill();
        n8n.close();
        await once(n8n, "close").catch(() => {});
    });

    const base = `http://127.0.0.1:${companionPort}`;
    await waitForHealth(base, child);
    const response = await fetch(`${base}/deploy`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" },
        body: JSON.stringify({
            workflow: {
                name: "Deployment handoff test",
                nodes: [{ name: "Manual Trigger", type: "n8n-nodes-base.manualTrigger", parameters: {}, position: [0, 0] }],
                connections: {},
            },
        }),
    });

    assert.equal(response.status, 201);
    const data = await response.json();
    assert.equal(data.workflowId, "workflow-123");
    assert.equal(data.editorUrl, editorUrl);
    assert.equal(data.active, false);
});
