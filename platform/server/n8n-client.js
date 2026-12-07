import http from "node:http";
import https from "node:https";
import net from "node:net";
import { lookup } from "node:dns/promises";

const MAX_RESPONSE_BYTES = 1_000_000;

function isPrivateIPv4(host) {
    const p = host.split(".").map(Number);
    if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    return p[0] === 10 || p[0] === 127 || p[0] === 0 ||
        (p[0] === 169 && p[1] === 254) ||
        (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
        (p[0] === 192 && p[1] === 168) ||
        (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
        (p[0] === 192 && p[1] === 0 && p[2] === 0) ||
        (p[0] === 192 && p[1] === 0 && p[2] === 2) ||
        (p[0] === 192 && p[1] === 88 && p[2] === 99) ||
        (p[0] === 198 && (p[1] === 18 || p[1] === 19)) ||
        (p[0] === 198 && p[1] === 51 && p[2] === 100) ||
        (p[0] === 203 && p[1] === 0 && p[2] === 113) ||
        p[0] >= 224;
}

function isPrivateAddress(address) {
    const family = net.isIP(address);
    if (family === 4) return isPrivateIPv4(address);
    if (family === 6) {
        const value = address.toLowerCase();
        if (value === "::1" || value === "::" || value.startsWith("fc") ||
            value.startsWith("fd") || value.startsWith("fe80:") ||
            value.startsWith("ff") || value.startsWith("::ffff:")) return true;

        // Only global-unicast IPv6 space is accepted. Exclude transition,
        // documentation, benchmarking and special-purpose allocations.
        const parts = value.split(":").filter(Boolean);
        const first = Number.parseInt(parts[0] || "0", 16);
        const second = Number.parseInt(parts[1] || "0", 16);
        if (first < 0x2000 || first > 0x3fff) return true;
        if (first === 0x2001 && (second <= 0x01ff || second === 0x0db8)) return true;
        if (first === 0x2002 || first === 0x3fff) return true;
        return false;
    }
    return true;
}

async function resolvePublicAddress(baseUrl) {
    const host = new URL(baseUrl).hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host)) {
        if (isPrivateAddress(host)) {
            throw new Error("Remote n8n URL must resolve to a public address.");
        }
        return { address: host, family: net.isIP(host) };
    }

    let records;
    try {
        records = await lookup(host, { all: true, verbatim: true });
    } catch {
        throw new Error("Could not resolve the remote n8n hostname. Check the instance URL and DNS configuration.");
    }
    if (!records.length || records.some(record => isPrivateAddress(record.address))) {
        throw new Error("Remote n8n hostname resolves to a private or reserved network address, which is not allowed.");
    }
    return records[0];
}

export function validateRemoteInstanceUrl(value) {
    let url;
    try {
        url = new URL(value);
    } catch {
        throw new Error("Enter a valid n8n instance URL.");
    }
    if (url.protocol !== "https:") throw new Error("Remote n8n connections must use HTTPS.");
    if (url.username || url.password) throw new Error("Do not put credentials in the instance URL.");
    if (url.search || url.hash) throw new Error("The instance URL must not contain a query string or fragment.");

    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (host === "localhost" || host.endsWith(".localhost") ||
        host.endsWith(".local") || host.endsWith(".internal")) {
        throw new Error("Local and private hostnames cannot be used for remote connections.");
    }
    if (net.isIP(host) && isPrivateAddress(host)) {
        throw new Error("Private or reserved IP addresses cannot be used for remote connections.");
    }

    url.pathname = url.pathname.replace(/\/+$/, "");
    return url.toString().replace(/\/$/, "");
}

export function validateLocalInstanceUrl(value) {
    let url;
    try {
        url = new URL(value);
    } catch {
        throw new Error("Enter a valid local n8n URL.");
    }
    const allowedHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
    if (!allowedHosts.has(url.hostname) || !["http:", "https:"].includes(url.protocol)) {
        throw new Error("The companion only accepts n8n running on this computer (localhost).");
    }
    if (url.port && url.port !== "5678") {
        throw new Error("The default local n8n port is 5678 in this setup.");
    }
    return url.toString().replace(/\/$/, "");
}

function requestJson(target, options, pinnedAddress) {
    const transport = target.protocol === "https:" ? https : http;
    return new Promise((resolve, reject) => {
        const requestOptions = {
            method: options.method || "GET",
            headers: options.headers,
        };

        if (pinnedAddress) {
            requestOptions.lookup = (_hostname, lookupOptions, callback) => {
                if (lookupOptions?.all) {
                    callback(null, [{ address: pinnedAddress.address, family: pinnedAddress.family }]);
                } else {
                    callback(null, pinnedAddress.address, pinnedAddress.family);
                }
            };
        }

        const request = transport.request(target, requestOptions, response => {
            const chunks = [];
            let size = 0;

            response.on("data", chunk => {
                size += chunk.length;
                if (size > MAX_RESPONSE_BYTES) {
                    request.destroy(new Error("n8n API response is too large."));
                    return;
                }
                chunks.push(chunk);
            });
            response.on("error", reject);
            response.on("end", () => {
                resolve({
                    status: response.statusCode || 0,
                    text: Buffer.concat(chunks).toString("utf8"),
                });
            });
        });

        request.setTimeout(12_000, () => request.destroy(new Error("n8n API request timed out.")));
        request.on("error", reject);
        if (options.body) request.write(options.body);
        request.end();
    });
}

async function n8nRequest(baseUrl, apiKey, path, options = {}, pinnedAddress = null) {
    const target = new URL(\`\${baseUrl}/api/v1\${path}\`);
    if (pinnedAddress && target.protocol !== "https:") {
        throw new Error("Pinned remote n8n connections must use HTTPS.");
    }

    const headers = {
        "X-N8N-API-KEY": apiKey,
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
    };

    let response;
    try {
        response = await requestJson(target, { ...options, headers }, pinnedAddress);
    } catch (error) {
        if (/timed out/i.test(String(error.message))) {
            throw new Error("n8n did not respond within 12 seconds. Check the instance and try again.");
        }
        if (/too large/i.test(String(error.message))) throw error;
        throw new Error("Could not reach the n8n API. Check the instance URL, network and reverse-proxy configuration.");
    }

    let data = {};
    try {
        data = response.text ? JSON.parse(response.text) : {};
    } catch {
        data = { message: response.text.slice(0, 300) };
    }

    if (response.status >= 300 && response.status < 400) {
        throw new Error("n8n redirected the API request. Check the instance URL and reverse-proxy configuration.");
    }
    if (response.status < 200 || response.status >= 300) {
        const detail = data.message || data.error || \`HTTP \${response.status}\`;
        throw new Error(\`n8n API error: \${String(detail).slice(0, 240)}\`);
    }
    return data;
}

export async function testN8nConnection(baseUrl, apiKey, { allowLocal = false } = {}) {
    if (allowLocal) validateLocalInstanceUrl(baseUrl);
    if (!apiKey || typeof apiKey !== "string" || apiKey.length < 12 || apiKey.length > 500) {
        throw new Error("Enter a valid n8n API key.");
    }

    const resolvedAddress = allowLocal ? null : await resolvePublicAddress(baseUrl);
    const result = await n8nRequest(baseUrl, apiKey, "/workflows?limit=1", {}, resolvedAddress);
    return {
        connected: true,
        workflowCountReturned: Array.isArray(result.data) ? result.data.length : null,
        resolvedAddress,
    };
}

export async function createN8nWorkflow(baseUrl, apiKey, workflowPayload, { resolvedAddress = null } = {}) {
    return n8nRequest(
        baseUrl,
        apiKey,
        "/workflows",
        { method: "POST", body: JSON.stringify(workflowPayload) },
        resolvedAddress,
    );
}
