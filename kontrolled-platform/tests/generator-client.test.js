import test from "node:test";
import assert from "node:assert/strict";
import { normalizeWebhookPayload, validatePrompt } from "../companion/generator-client.js";

test("trims valid generation prompts", () => {
    assert.equal(validatePrompt("  Build a lead intake workflow  "), "Build a lead intake workflow");
});

test("rejects prompts outside the supported length", () => {
    assert.throws(() => validatePrompt("short"), /8–6,000/);
    assert.throws(() => validatePrompt("x".repeat(6001)), /8–6,000/);
});

test("normalizes common n8n response wrappers", () => {
    const wrapped = [{ json: { output: JSON.stringify({ workflow: { nodes: [], connections: {} } }) } }];
    assert.deepEqual(normalizeWebhookPayload(wrapped), { workflow: { nodes: [], connections: {} } });
});

test("preserves a direct workflow response", () => {
    const workflow = { name: "Example", nodes: [], connections: {} };
    assert.deepEqual(normalizeWebhookPayload(workflow), workflow);
});
