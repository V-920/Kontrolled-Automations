import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWorkflowStore } from "../companion/workflow-store.js";
const sample = { name:"Lead capture", nodes:[{id:"1",name:"Webhook"}], connections:{} };
test("workflow store saves, lists, retrieves, updates and deletes records", async t => {
  const dir = await mkdtemp(join(tmpdir(),"kontrolled-library-")); t.after(() => rm(dir,{recursive:true,force:true}));
  const store = createWorkflowStore(dir), saved = await store.save({workflow:sample,description:"Capture leads"});
  assert.equal(saved.version,1); assert.equal((await store.list()).length,1); assert.equal((await store.get(saved.id)).workflow.name,"Lead capture");
  const updated = await store.update(saved.id,{workflow:{...sample,name:"Lead capture v2"}});
  assert.equal(updated.version,2); assert.equal((await store.list())[0].version,2);
  assert.equal(await store.remove(saved.id),true); assert.equal(await store.get(saved.id),null); assert.equal(await store.remove(saved.id),false);
});
test("workflow store rejects malformed, oversized and path-like input", async t => {
  const dir = await mkdtemp(join(tmpdir(),"kontrolled-library-")); t.after(() => rm(dir,{recursive:true,force:true}));
  const store = createWorkflowStore(dir);
  await assert.rejects(store.save({workflow:{nodes:[]}}),/valid n8n workflow/i);
  await assert.rejects(store.get("../../outside"),/Invalid workflow ID/i);
  await assert.rejects(store.save({workflow:{name:"Huge",nodes:[{data:"x".repeat(1_000_100)}],connections:{}}}),/1 MB/i);
});
