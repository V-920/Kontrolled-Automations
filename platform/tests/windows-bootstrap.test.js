import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const scripts = new URL("../scripts/", import.meta.url);

test("first-run bootstrap generates local secrets and preserves existing configuration", async () => {
  const source = await readFile(new URL("Initialize-Kontrolled.ps1", scripts), "utf8");
  assert.match(source, /if\s*\(Test-Path\s+\$EnvPath\)[\s\S]*?leaving it unchanged/i);
  assert.match(source, /RandomNumberGenerator/);
  assert.match(source, /New-RandomHex\s+32/);
  assert.match(source, /N8N_ENCRYPTION_KEY=\$encryptionKey/);
  assert.match(source, /LOCAL_N8N_API_KEY=/);
  assert.match(source, /GENERATOR_WEBHOOK_URL=/);
});

test("one-click launcher initializes configuration before starting Docker", async () => {
  const source = await readFile(new URL("Start-Kontrolled.ps1", scripts), "utf8");
  assert.match(source, /Initialize-Kontrolled\.ps1/);
  assert.ok(source.indexOf("Initialize-Kontrolled.ps1") < source.indexOf("& $DockerCliPath info"));
});
