import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";

async function reservePort() {
    const { createServer: createProbe } = await import("node:net");
    const server = createProbe();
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
        if (child.exitCode !== null) throw new Error("Backend process exited before becoming ready.");
        try {
            const response = await fetch(`${baseUrl}/api/health`);
            if (response.ok) return;
        } catch {
            // The backend may still be starting.
        }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error("Backend did not become ready in time.");
}

test("backend proxies automation and website generation to their separate configured factories", async t => {
    const secret = "test-generator-secret";
    const accessToken = "test-kontrolled-access-token";
    const received = [];
    const factory = createServer(async (req, res) => {
        let raw = "";
        for await (const chunk of req) raw += chunk;
        received.push({ path: req.url, body: JSON.parse(raw), secret: req.headers["x-kontrolled-generator-key"] });
        res.writeHead(200, { "Content-Type": "application/json" });
        if (req.url === "/automation") {
            res.end(JSON.stringify({
                workflow: { name: "Generated workflow", nodes: [], connections: {} },
                requirements: ["Configure credentials in n8n"],
            }));
        } else if (req.url === "/website") {
            res.end(JSON.stringify({ html: "<!doctype html><html><body>Generated site</body></html>" }));
        } else {
            res.writeHead(404);
            res.end(JSON.stringify({ error: "Unknown factory route" }));
        }
    });
    await new Promise((resolve, reject) => {
        factory.once("error", reject);
        factory.listen(0, "127.0.0.1", resolve);
    });
    const factoryPort = factory.address().port;
    const backendPort = await reservePort();
    const child = spawn(process.execPath, ["server/index.js"], {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        env: {
            ...process.env,
            NODE_ENV: "test",
            HOST: "127.0.0.1",
            PORT: String(backendPort),
            KONTROLLED_ACCESS_TOKEN: accessToken,
            GENERATOR_WEBHOOK_URL: `http://127.0.0.1:${factoryPort}/automation`,
            WEBSITE_GENERATOR_WEBHOOK_URL: `http://127.0.0.1:${factoryPort}/website`,
            GENERATOR_WEBHOOK_SECRET: secret,
        },
        stdio: "ignore",
    });
    t.after(async () => {
        if (child.exitCode === null) {
            child.kill();
            await new Promise(resolve => child.once("exit", resolve));
        }
        await new Promise((resolve, reject) => factory.close(error => error ? reject(error) : resolve()));
    });

    const baseUrl = `http://127.0.0.1:${backendPort}`;
    await waitForHealth(baseUrl, child);

    const unauthorized = await fetch(`${baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Build a contact form workflow" }),
    });
    assert.equal(unauthorized.status, 401);

    const automation = await fetch(`${baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Kontrolled-Token": accessToken },
        body: JSON.stringify({ prompt: "  Build a contact form workflow  " }),
    });
    assert.equal(automation.status, 200);
    const automationBody = await automation.json();
    assert.equal(automationBody.workflow.name, "Generated workflow");
    assert.deepEqual(automationBody.requirements, ["Configure credentials in n8n"]);

    const website = await fetch(`${baseUrl}/api/generate/website`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Kontrolled-Token": accessToken },
        body: JSON.stringify({ prompt: "Build a portfolio website" }),
    });
    assert.equal(website.status, 200);
    assert.match((await website.json()).html, /Generated site/);

    assert.deepEqual(received.map(item => item.path), ["/automation", "/website"]);
    assert.equal(received[0].body.prompt, "Build a contact form workflow");
    assert.equal(received[0].body.request_type, "automation");
    assert.equal(received[1].body.prompt, "Build a portfolio website");
    assert.equal(received[1].body.request_type, "website");
    assert.ok(received.every(item => item.secret === secret));
});
