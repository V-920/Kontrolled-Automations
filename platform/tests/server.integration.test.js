import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

async function reservePort() {
    const { createServer } = await import("node:net");
    const server = createServer();
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    const port = server.address().port;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    return port;
}

async function waitForHealth(baseUrl, child) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
        if (child.exitCode !== null) {
            throw new Error("Backend process exited before becoming ready.");
        }
        try {
            const response = await fetch(`${baseUrl}/api/health`);
            if (response.ok) return;
        } catch {
            // The server may still be starting.
        }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error("Backend did not become ready in time.");
}

test("backend exposes health, allows read-only validation, and protects deployment routes", async t => {
    const port = await reservePort();
    const accessToken = "test-kontrolled-access-token";
    const child = spawn(process.execPath, ["server/index.js"], {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        env: {
            ...process.env,
            NODE_ENV: "test",
            HOST: "127.0.0.1",
            PORT: String(port),
            KONTROLLED_ACCESS_TOKEN: accessToken,
        },
        stdio: "ignore",
    });
    t.after(async () => {
        if (child.exitCode === null) {
            child.kill();
            await new Promise(resolve => child.once("exit", resolve));
        }
    });

    const baseUrl = `http://127.0.0.1:${port}`;
    await waitForHealth(baseUrl, child);

    const rootPage = await fetch(`${baseUrl}/`);
    assert.equal(rootPage.status, 200);
    assert.match(await rootPage.text(), /Automation Builder/);
    const legacyIndex = await fetch(`${baseUrl}/index.html`);
    assert.equal(legacyIndex.status, 200);
    assert.match(await legacyIndex.text(), /Automation Builder/);

    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), {
        ok: true,
        service: "kontrolled-backend",
        version: "0.1.0",
    });
    assert.equal(health.headers.get("x-content-type-options"), "nosniff");
    assert.equal(health.headers.get("x-frame-options"), "DENY");
    assert.equal(health.headers.get("referrer-policy"), "no-referrer");
    assert.equal(health.headers.get("cross-origin-resource-policy"), "same-origin");

    const accepted = await fetch(`${baseUrl}/api/workflows/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflow: { name: "Test", nodes: [], connections: {} } }),
    });
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).valid, true);

    const invalid = await fetch(`${baseUrl}/api/workflows/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflow: { name: "Broken", nodes: [{ name: "Needs setup", type: "" }], connections: { Missing: {} } } }),
    });
    assert.equal(invalid.status, 422);
    const invalidBody = await invalid.json();
    assert.equal(invalidBody.valid, false);
    assert.ok(invalidBody.errors.some(error => error.includes("Needs setup")));
    assert.ok(invalidBody.errors.some(error => error.includes("Missing")));

    const rejectedTokenCheck = await fetch(`${baseUrl}/api/access/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "incorrect-token" }),
    });
    assert.equal(rejectedTokenCheck.status, 401);
    assert.deepEqual(await rejectedTokenCheck.json(), { valid: false });

    const acceptedTokenCheck = await fetch(`${baseUrl}/api/access/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: accessToken }),
    });
    assert.equal(acceptedTokenCheck.status, 200);
    assert.deepEqual(await acceptedTokenCheck.json(), { valid: true });

    const protectedRoute = await fetch(`${baseUrl}/api/connections/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Kontrolled-Token": "incorrect-token" },
        body: JSON.stringify({ instanceUrl: "https://example.com", apiKey: "test-api-key-123456" }),
    });
    assert.equal(protectedRoute.status, 401);
    assert.deepEqual(await protectedRoute.json(), { error: "Access token is missing or incorrect." });
});


test("backend rejects malformed JSON, blocks static traversal, and serves HEAD without a body", async t => {
    const port = await reservePort();
    const accessToken = "test-kontrolled-access-token";
    const child = spawn(process.execPath, ["server/index.js"], {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        env: {
            ...process.env,
            NODE_ENV: "test",
            HOST: "127.0.0.1",
            PORT: String(port),
            KONTROLLED_ACCESS_TOKEN: accessToken,
        },
        stdio: "ignore",
    });
    t.after(async () => {
        if (child.exitCode === null) {
            child.kill();
            await new Promise(resolve => child.once("exit", resolve));
        }
    });

    const baseUrl = `http://127.0.0.1:${port}`;
    await waitForHealth(baseUrl, child);

    const malformed = await fetch(`${baseUrl}/api/access/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{invalid-json",
    });
    assert.equal(malformed.status, 400);
    assert.match((await malformed.json()).error, /valid JSON/i);

    const oversized = await fetch(`${baseUrl}/api/access/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "x".repeat(1_500_100) }),
    });
    assert.equal(oversized.status, 413);
    assert.match((await oversized.json()).error, /too large/i);

    const traversal = await fetch(`${baseUrl}/%2e%2e%2f.env`);
    assert.equal(traversal.status, 403);

    const page = await fetch(`${baseUrl}/docs/local-setup.html`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/i);
    assert.equal(page.headers.get("x-frame-options"), "DENY");
    assert.equal(page.headers.get("permissions-policy"), "camera=(), microphone=(), geolocation=()");
    assert.match(await page.text(), /local setup/i);

    const head = await fetch(`${baseUrl}/`, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
});
