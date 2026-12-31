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
  assert.match(installer, /PublisherPattern "OpenJS Foundation"/);
  assert.match(installer, /Docker, Inc/);
});

test("Docker Desktop detection does not trust a standalone docker CLI", () => {
  assert.match(installer, /function Get-DockerDesktopPath/);
  assert.match(installer, /function Get-DockerCliPath\(\[string\]\$DesktopPath\)/);
  assert.match(installer, /\$dockerDesktopPath = Get-DockerDesktopPath/);
  assert.match(installer, /\$needsDocker = -not \[bool\]\$dockerDesktopPath/);
  assert.doesNotMatch(installer, /\$dockerInstalled\s*=\s*\[bool\]\$dockerCommand/);
});

test("installer verifies Node.js, Docker CLI, and shortcut after installation", () => {
  assert.match(installer, /Node\.js installation completed but verification failed/);
  assert.match(installer, /dockerVersionOutput = & \$dockerCliPath --version/);
  assert.match(installer, /Verified Docker CLI/);
  assert.match(installer, /Get-DockerCliPath -DesktopPath \$dockerDesktopPath/);
  assert.match(installer, /PublisherPattern "Docker,\? Inc"/);
  assert.match(installer, /Verified Node\.js executable signature/);
  assert.match(installer, /Test-Path -LiteralPath \$desktopShortcut -PathType Leaf/);
});

test("installer handles reboot-required setup without pretending prerequisites are ready", () => {
  assert.match(installer, /ExitCode -eq 3010/);
  assert.match(installer, /Restart Windows, then run Install-Kontrolled\.cmd again/);
});

test("Windows prerequisite installer asks before installing and preserves existing setup", () => {
  assert.match(installer, /Type YES to proceed/);
  assert.match(installer, /Install-Kontrolled-Shortcut\.ps1/);
  assert.match(installer, /3010/);
  assert.doesNotMatch(installer, /Remove-Item[^\n]*\.env/i);
});
