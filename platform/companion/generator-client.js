const MAX_RESPONSE_BYTES = 1_500_000;

export function validatePrompt(prompt) {
    if (typeof prompt !== "string" || prompt.trim().length < 8 || prompt.length > 6000) {
        throw new Error("Describe the automation in 8–6,000 characters.");
    }
    return prompt.trim();
}

export function normalizeWebhookPayload(payload) {
    let value = payload;
    for (let depth = 0; depth < 5; depth += 1) {
        if (Array.isArray(value)) {
            value = value[0] ?? {};
            continue;
        }
        if (typeof value === "string") {
            try {
                value = JSON.parse(value);
                continue;
            } catch {
                return value;
            }
        }
        if (value && typeof value === "object") {
            if (value.json !== undefined) {
                value = value.json;
                continue;
            }
            if (value.output !== undefined) {
                value = value.output;
                continue;
            }
            if (value.data !== undefined && !value.workflow && !value.html) {
                value = value.data;
                continue;
            }
        }
        break;
    }
    return value;
}

function validateWebhookUrl(value) {
    let endpoint;
    try {
        endpoint = new URL(value);
    } catch {
        throw new Error("Set GENERATOR_WEBHOOK_URL to the complete n8n Production webhook URL in the local .env file.");
    }
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
    if (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && loopback)) {
        throw new Error("The generator webhook must use HTTPS unless it is running on this computer.");
    }
    if (endpoint.username || endpoint.password || endpoint.hash) {
        throw new Error("The generator webhook URL must not contain embedded credentials or a fragment.");
    }
    return endpoint;
}

export async function generateWorkflow(webhookUrl, secret, prompt) {
    const cleanPrompt = validatePrompt(prompt);
    const endpoint = validateWebhookUrl(webhookUrl);
    const headers = { "Content-Type": "application/json", Accept: "application/json" };
    if (secret) headers["X-Kontrolled-Generator-Key"] = secret;

    let response;
    try {
        response = await fetch(endpoint, {
            method: "POST",
            headers,
            body: JSON.stringify({
                prompt: cleanPrompt,
                request_type: "automation",
                source: "kontrolled",
                output_contract: "workflow_and_manifest_v1",
            }),
            redirect: "manual",
            signal: AbortSignal.timeout(90_000),
        });
    } catch (error) {
        if (error.name === "TimeoutError" || error.name === "AbortError") {
            throw new Error("The n8n workflow took longer than 90 seconds. Check the execution in n8n and try again.");
        }
        throw new Error("Could not reach the local n8n generator webhook. Check that n8n is running, the factory is active, and the Production URL is correct.");
    }

    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > MAX_RESPONSE_BYTES) throw new Error("The n8n response is too large.");
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) throw new Error("The n8n response is too large.");

    let payload;
    try {
        payload = text ? JSON.parse(text) : {};
    } catch {
        throw new Error(`n8n returned HTTP ${response.status} with a non-JSON response. Check the factory's Respond to Webhook node.`);
    }
    if (response.status >= 300 && response.status < 400) {
        throw new Error("n8n redirected the webhook request. Check that you copied the Production URL exactly.");
    }
    if (!response.ok) {
        const detail = payload?.message || payload?.error || payload?.description;
        throw new Error(`n8n returned HTTP ${response.status}${detail ? `: ${String(detail).slice(0, 240)}` : ". Check the n8n execution log."}`);
    }
    const result = normalizeWebhookPayload(payload);
    if (result?.success === false || result?.workflow === null) {
        throw new Error(String(result.message || result.error || "The AI Workflow Factory could not produce a workflow.").slice(0, 300));
    }
    return result;
}


const MAX_WEBSITE_RESPONSE_BYTES = 2_000_000;

export async function generateWebsite(webhookUrl, secret, prompt) {
    const cleanPrompt = validatePrompt(prompt);
    const endpoint = validateWebhookUrl(webhookUrl);
    const headers = { "Content-Type": "application/json", Accept: "application/json" };
    if (secret) headers["X-Kontrolled-Generator-Key"] = secret;

    let response;
    try {
        response = await fetch(endpoint, {
            method: "POST",
            headers,
            body: JSON.stringify({ prompt: cleanPrompt, request_type: "website", source: "kontrolled" }),
            redirect: "manual",
            signal: AbortSignal.timeout(90_000),
        });
    } catch (error) {
        if (error.name === "TimeoutError" || error.name === "AbortError") {
            throw new Error("The Website Factory took longer than 90 seconds. Check its execution in n8n and try again.");
        }
        throw new Error("Could not reach the local Website Factory webhook. Check that n8n is running, the workflow is active, and the Production URL is correct.");
    }

    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > MAX_WEBSITE_RESPONSE_BYTES) throw new Error("The generated website response is too large (2 MB limit).");
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_WEBSITE_RESPONSE_BYTES) throw new Error("The generated website response is too large (2 MB limit).");

    let payload;
    try {
        payload = text ? JSON.parse(text) : {};
    } catch {
        throw new Error("n8n returned HTTP " + response.status + " with a non-JSON response. Check the Website Factory's Respond to Webhook node.");
    }
    if (response.status >= 300 && response.status < 400) {
        throw new Error("n8n redirected the Website Factory request. Check that you copied the Production URL exactly.");
    }
    if (!response.ok) {
        const detail = payload?.message || payload?.error || payload?.description;
        throw new Error("n8n returned HTTP " + response.status + (detail ? ": " + String(detail).slice(0, 240) : ". Check the n8n execution log."));
    }

    const result = normalizeWebhookPayload(payload);
    if (result?.success === false) {
        throw new Error(String(result.message || result.error || "The Website Factory could not generate a website.").slice(0, 300));
    }
    const html = typeof result === "string" ? result : result?.html || result?.index_html || result?.website_html;
    if (typeof html !== "string" || !html.trim()) throw new Error("Website Factory response must contain an html field.");
    if (Buffer.byteLength(html, "utf8") > MAX_WEBSITE_RESPONSE_BYTES) throw new Error("The generated website is too large (2 MB limit).");
    return {
        html,
        title: typeof result?.title === "string" ? result.title.slice(0, 160) : "",
        fileName: typeof result?.fileName === "string" ? result.fileName.slice(0, 120) : "index.html",
        implementationSummary: typeof result?.implementationSummary === "string" ? result.implementationSummary.slice(0, 2000) : "",
        requirements: Array.isArray(result?.requirements) ? result.requirements : [],
    };
}
