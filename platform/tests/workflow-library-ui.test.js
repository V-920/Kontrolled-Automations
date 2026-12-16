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
  assert.match(html, /id="saveWorkflowBtn"/);
  assert.match(html, /id="saveWorkflowStatus"/);
  assert.match(html, /href="\\/workflow-library\\.html">\\s*Workflow Library\\s*<\\/a>/);
  assert.match(libraryHtml, /id="exportBtn"/);
  assert.doesNotMatch(html, /\\\\n\\s*Workflow Library/);
  assert.match(js, /workflowReviewed/);
  assert.match(js, /editingLibraryId/);
  assert.match(js, /method: editing \\? 'PUT' : 'POST'/);
});

test("Workflow Library opens the n8n tab before asynchronous deployment", async () => {
  const js = await readFile(join(root, "workflow-library.js"), "utf8");
  assert.ok(js.indexOf('window.open("about:blank"') < js.indexOf('await request("/workflows/"+id+"/deploy"'));
});

test("Local workflow data directory is excluded from Git", async () => {
  const ignore = await readFile(join(root, "..", ".gitignore"), "utf8");
  assert.match(ignore, /^data\\/$/m);
});
