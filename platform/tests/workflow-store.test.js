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
test("workflow store restores a version 1 backup with fresh inactive library records", async t => {
  const dir = await mkdtemp(join(tmpdir(),"kontrolled-library-import-")); t.after(() => rm(dir,{recursive:true,force:true}));
  const store = createWorkflowStore(dir);
  const backup = { format:"kontrolled-workflow-library", version:1, workflows:[{id:"old-id",name:"Imported lead flow",description:"From backup",deployedAt:"2020-01-01",workflow:sample}] };
  const imported = await store.importBackup(backup);
  assert.equal(imported.length,1);
  assert.notEqual(imported[0].id,"old-id");
  assert.equal(imported[0].name,"Imported lead flow");
  assert.equal(imported[0].deployedAt,null);
  assert.equal((await store.list()).length,1);
});
test("workflow store validates the whole backup before writing and rolls back failed imports", async t => {
  const dir = await mkdtemp(join(tmpdir(),"kontrolled-library-invalid-import-")); t.after(() => rm(dir,{recursive:true,force:true}));
  const store = createWorkflowStore(dir);
  await assert.rejects(store.importBackup({format:"wrong",version:1,workflows:[]}),/supported Kontrolled/i);
  await assert.rejects(store.importBackup({format:"kontrolled-workflow-library",version:1,workflows:[{workflow:sample},{workflow:{nodes:[]}}]}),/valid n8n workflow/i);
  assert.equal((await store.list()).length,0);
  await assert.rejects(store.importBackup({format:"kontrolled-workflow-library",version:1,workflows:Array.from({length:101},()=>({workflow:sample}))}),/at most 100/i);
});
