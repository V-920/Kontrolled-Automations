import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const MAX_BYTES = 1_000_000;
const ID_RE = /^[a-f0-9-]{36}$/i;

function normalizeWorkflow(value) {
  const workflow = value?.workflow || value;
  if (!workflow || typeof workflow !== "object" || Array.isArray(workflow) || !Array.isArray(workflow.nodes) || !workflow.connections || typeof workflow.connections !== "object") {
    throw new Error("A valid n8n workflow with nodes and connections is required.");
  }
  const serialized = JSON.stringify(workflow);
  if (Buffer.byteLength(serialized, "utf8") > MAX_BYTES) throw new Error("Workflow JSON exceeds the 1 MB library limit.");
  return JSON.parse(serialized);
}
function checkedId(id) {
  if (!ID_RE.test(String(id || ""))) throw new Error("Invalid workflow ID.");
  return String(id);
}
export function createWorkflowStore(directory) {
  const file = id => join(directory, checkedId(id) + ".json");
  async function read(id) {
    try { return JSON.parse(await readFile(file(id), "utf8")); }
    catch (error) { if (error.code === "ENOENT") return null; throw error; }
  }
  async function write(record) {
    await mkdir(directory, { recursive: true });
    const target = file(record.id), temporary = target + "." + randomUUID() + ".tmp";
    await writeFile(temporary, JSON.stringify(record, null, 2), { encoding: "utf8", flag: "wx", mode: 0o600 });
    await rename(temporary, target);
    return record;
  }
  return {
    async list() {
      await mkdir(directory, { recursive: true });
      const names = (await readdir(directory)).filter(name => ID_RE.test(name.replace(/\.json$/, "")) && name.endsWith(".json"));
      const items = await Promise.all(names.map(async name => {
        try {
          const r = JSON.parse(await readFile(join(directory, name), "utf8"));
          return { id:r.id, name:r.name, description:r.description, createdAt:r.createdAt, updatedAt:r.updatedAt, deployedAt:r.deployedAt || null, n8nWorkflowId:r.n8nWorkflowId || null, version:r.version || 1 };
        } catch { return null; }
      }));
      return items.filter(Boolean).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    get: read,
    async save(input) {
      const workflow = normalizeWorkflow(input.workflow), now = new Date().toISOString();
      return write({ id:randomUUID(), name:String(input.name || workflow.name || "Untitled workflow").trim().slice(0,120) || "Untitled workflow", description:String(input.description || "").trim().slice(0,500), createdAt:now, updatedAt:now, version:1, deployedAt:null, n8nWorkflowId:null, workflow });
    },
    async update(id,input) {
      const current = await read(id); if (!current) return null;
      const workflow = normalizeWorkflow(input.workflow);
      current.workflow = workflow; current.name = String(input.name || workflow.name || current.name).trim().slice(0,120) || current.name;
      if (input.description !== undefined) current.description = String(input.description).trim().slice(0,500);
      current.updatedAt = new Date().toISOString(); current.version = (current.version || 1) + 1;
      return write(current);
    },
    async markDeployed(id,n8nWorkflowId) {
      const current = await read(id); if (!current) return null;
      current.deployedAt = new Date().toISOString(); current.updatedAt = current.deployedAt; current.n8nWorkflowId = n8nWorkflowId || null;
      return write(current);
    },
    async remove(id) {
      try { await rm(file(id)); return true; }
      catch (error) { if (error.code === "ENOENT") return false; throw error; }
    }
  };
}
