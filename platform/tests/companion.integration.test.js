import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return server.address().port;
}

async function waitForHealth(base, child) {
    for (let attempt = 0; attempt < 50; attempt += 1) {
        if (child.exitCode !== null) throw new Error("Companion exited before becoming ready.");
        try {
            const response = await fetch(base + "/health");
            if (response.ok) return;
        } catch {}
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error("Companion did not become ready.");
}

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
