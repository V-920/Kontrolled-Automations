import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

test("Automation Builder exposes the local library save action and navigation", async () => {
  const html = await readFile(join(root, "automation.html"), "utf8");
  const js = await readFile(join(root, "automation.js"), "utf8");
  const libraryHtml = await readFile(join(root, "workflow-library.html"), "utf8");
  assert.ok(html.includes('id="saveWorkflowBtn"'));
  assert.ok(html.includes('id="saveWorkflowStatus"'));
  assert.ok(html.includes('href="/workflow-library.html">'));
  assert.ok(html.includes("Workflow Library"));
  assert.ok(libraryHtml.includes('id="exportBtn"'));
  assert.ok(!html.includes("\\n     Workflow Library"));
  assert.ok(js.includes("workflowReviewed"));
  assert.ok(js.includes("editingLibraryId"));
  assert.ok(js.includes("method: editing ? 'PUT' : 'POST'"));
});

test("Workflow Library opens the n8n tab before asynchronous deployment", async () => {
  const js = await readFile(join(root, "workflow-library.js"), "utf8");
  assert.ok(js.indexOf('window.open("about:blank"') < js.indexOf('await request("/workflows/"+id+"/deploy"'));
});

test("Local workflow data directory is excluded from Git", async () => {
  const ignore = await readFile(join(root, "..", ".gitignore"), "utf8");
  assert.ok(ignore.split(String.fromCharCode(10)).includes("data/"));
});


test("Automation Builder status helper is hoisted before saved workflow restoration", async () => {
  const js = await readFile(join(root, "automation.js"), "utf8");
  assert.match(js, /function setStatus\(id, message, type = ''\)/);
  assert.doesNotMatch(js, /const setStatus =/);
});

test("All browser tools default a portless loopback Companion URL to port 4317", async () => {
  const files = ["automation.js", "website-builder.js", "workflow-library.js"];
  for (const file of files) {
    const js = await readFile(join(root, file), "utf8");
    assert.match(js, /(?:url|u)\.port\s*=\s*["']4317["']/);
    assert.match(js, /port\s*!==?\s*["']4317["']/);
  }
});
