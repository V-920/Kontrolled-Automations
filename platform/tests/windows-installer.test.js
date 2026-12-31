import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const installer = await readFile(new URL("../scripts/Install-Kontrolled.ps1", import.meta.url), "utf8");

test("Windows prerequisite installer uses official vendor download hosts", () => {
  assert.match(installer, /https:\/\/nodejs\.org\/dist\/index\.json/);
  assert.match(installer, /https:\/\/desktop\.docker\.com\/win\/main\/amd64\//);
});

test("Windows prerequisite installer verifies signatures and Node.js checksum", () => {
  assert.match(installer, /Get-AuthenticodeSignature/);
  assert.match(installer, /Get-FileHash[\s\S]*SHA256/);
  assert.match(installer, /OpenJS Foundation\|Node/);
  assert.match(installer, /Docker, Inc/);
});

test("Windows prerequisite installer asks before installing and preserves existing setup", () => {
  assert.match(installer, /Type YES to proceed/);
  assert.match(installer, /Install-Kontrolled-Shortcut\.ps1/);
  assert.match(installer, /3010/);
  assert.doesNotMatch(installer, /Remove-Item[^\n]*\.env/i);
});
