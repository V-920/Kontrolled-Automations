import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
    assert.equal(oversized.status, 413);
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


test("Companion proxies Website Factory generation only for paired, allowed-origin requests", async t => {
    const factory = createServer(async (req, res) => {
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const body = JSON.parse(raw);
        assert.equal(body.request_type, "website");
        assert.equal(body.prompt, "Build a simple portfolio website");
        assert.equal(req.headers["x-kontrolled-generator-key"], "test-generator-secret");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ html: "<!doctype html><html><head><title>Test</title></head><body>Website</body></html>", title: "Test site" }));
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
            WEBSITE_GENERATOR_WEBHOOK_URL: "http://127.0.0.1:" + factoryPort + "/website-factory",
            GENERATOR_WEBHOOK_SECRET: "test-generator-secret",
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

    const base = "http://127.0.0.1:" + companionPort;
    await waitForHealth(base, child);

    const connect = await fetch(base + "/website/connect", {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" },
        body: "{}",
    });
    assert.equal(connect.status, 200);
    const connectData = await connect.json();
    assert.equal(connectData.connected, true);
    assert.match(connectData.message, /live webhook reachability will be checked when you generate/i);

    const denied = await fetch(base + "/generate/website", {
        method: "POST",
        headers: { Origin: "https://untrusted.example", "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" },
        body: JSON.stringify({ prompt: "Build a simple portfolio website" }),
    });
    assert.equal(denied.status, 403);

    const unauthorized = await fetch(base + "/generate/website", {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Build a simple portfolio website" }),
    });
    assert.equal(unauthorized.status, 401);

    const response = await fetch(base + "/generate/website", {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" },
        body: JSON.stringify({ prompt: "Build a simple portfolio website" }),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    const data = await response.json();
    assert.match(data.html, /<!doctype html>/i);
    assert.equal(data.title, "Test site");
});

test("Companion requires pairing and supports local workflow library CRUD", async t => {
    const directory = await mkdtemp(join(tmpdir(), "kontrolled-companion-library-"));
    const companionPort = await new Promise(resolve => {
        const probe = createServer();
        probe.listen(0, "127.0.0.1", () => { const port = probe.address().port; probe.close(() => resolve(port)); });
    });
    const origin = "https://kontrolled.example";
    const child = spawn(process.execPath, ["companion/index.js"], {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        env: { ...process.env, COMPANION_PORT: String(companionPort), COMPANION_TOKEN: "test-companion-token", KONTROLLED_APP_ORIGINS: origin, LOCAL_N8N_API_KEY: "", KONTROLLED_WORKFLOW_DIR: directory },
        stdio: "ignore",
    });
    t.after(async () => { child.kill(); await rm(directory, { recursive: true, force: true }); });
    const base = "http://127.0.0.1:" + companionPort;
    await waitForHealth(base, child);
    const headers = { Origin: origin, "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" };
    const unauthorized = await fetch(base + "/workflows", { headers: { Origin: origin } });
    assert.equal(unauthorized.status, 401);
    const saved = await fetch(base + "/workflows", { method: "POST", headers, body: JSON.stringify({ workflow: { name: "Saved locally", nodes: [], connections: {} } }) });
    assert.equal(saved.status, 201);
    const item = (await saved.json()).workflow;
    const loaded = await fetch(base + "/workflows/" + item.id, { headers });
    assert.equal(loaded.status, 200);
    assert.equal((await loaded.json()).workflow.workflow.name, "Saved locally");

    const updated = await fetch(base + "/workflows/" + item.id, { method: "PUT", headers, body: JSON.stringify({ workflow: { name: "Saved locally v2", nodes: [], connections: {} } }) });
    assert.equal(updated.status, 200);
    const updatedRecord = (await updated.json()).workflow;
    assert.equal(updatedRecord.id, item.id);
    assert.equal(updatedRecord.version, 2);
    const listed = await fetch(base + "/workflows", { headers });
    assert.equal((await listed.json()).workflows.length, 1);
    const deleted = await fetch(base + "/workflows/" + item.id, { method: "DELETE", headers });
    assert.equal(deleted.status, 200);
    const missing = await fetch(base + "/workflows/" + item.id, { headers });
    assert.equal(missing.status, 404);
});


test("Companion imports supported workflow-library backups only for paired, allowed-origin requests", async t => {
    const directory = await mkdtemp(join(tmpdir(), "kontrolled-companion-import-"));
    const companionPort = await new Promise(resolve => {
        const probe = createServer();
        probe.listen(0, "127.0.0.1", () => { const port = probe.address().port; probe.close(() => resolve(port)); });
    });
    const origin = "https://kontrolled.example";
    const child = spawn(process.execPath, ["companion/index.js"], {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        env: { ...process.env, COMPANION_PORT: String(companionPort), COMPANION_TOKEN: "test-companion-token", KONTROLLED_APP_ORIGINS: origin, LOCAL_N8N_API_KEY: "", KONTROLLED_WORKFLOW_DIR: directory },
        stdio: "ignore",
    });
    t.after(async () => { child.kill(); await rm(directory, { recursive: true, force: true }); });
    const base = "http://127.0.0.1:" + companionPort;
    await waitForHealth(base, child);
    const headers = { Origin: origin, "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" };
    const backup = { format: "kontrolled-workflow-library", version: 1, workflows: [{ name: "Restored flow", description: "Imported safely", workflow: { name: "Restored flow", nodes: [], connections: {} } }] };

    const unauthorized = await fetch(base + "/workflows/import", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(backup) });
    assert.equal(unauthorized.status, 401);

    const invalid = await fetch(base + "/workflows/import", { method: "POST", headers, body: JSON.stringify({ format: "unknown", version: 1, workflows: [] }) });
    assert.equal(invalid.status, 400);
    assert.match((await invalid.json()).error, /supported Kontrolled/i);

    const response = await fetch(base + "/workflows/import", { method: "POST", headers, body: JSON.stringify(backup) });
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.equal(result.imported, 1);
    assert.equal(result.workflows[0].name, "Restored flow");
    const listed = await fetch(base + "/workflows", { headers });
    assert.equal((await listed.json()).workflows.length, 1);
});

test("Companion returns HTTP 413 for oversized request bodies and 400 for malformed JSON", async t => {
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
            KONTROLLED_APP_ORIGINS: origin,
            LOCAL_N8N_API_KEY: "",
        },
        stdio: "ignore",
    });
    t.after(() => child.kill());

    const base = "http://127.0.0.1:" + companionPort;
    await waitForHealth(base, child);
    const headers = { Origin: origin, "Content-Type": "application/json", "X-Companion-Token": "test-companion-token" };

    const oversized = await fetch(base + "/workflows", {
        method: "POST",
        headers,
        body: "x".repeat(1_500_001),
    });
    assert.equal(oversized.status, 413);
    assert.match((await oversized.json()).error, /too large/i);

    const malformed = await fetch(base + "/workflows", {
        method: "POST",
        headers,
        body: "{invalid",
    });
    assert.equal(malformed.status, 400);
    assert.match((await malformed.json()).error, /invalid json/i);
});
