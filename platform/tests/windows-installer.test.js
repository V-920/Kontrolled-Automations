import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const installer = await readFile(new URL("../scripts/Install-Kontrolled.ps1", import.meta.url), "utf8");
const bootstrap = await readFile(new URL("../scripts/Kontrolled-Setup.ps1", import.meta.url), "utf8");
const launcher = await readFile(new URL("../scripts/Start-Kontrolled.ps1", import.meta.url), "utf8");
const shortcut = await readFile(new URL("../scripts/Install-Kontrolled-Shortcut.ps1", import.meta.url), "utf8");

test("Windows prerequisite installer uses official vendor download hosts", () => {
  assert.match(installer, /https:\/\/nodejs\.org\/dist\/index\.json/);
  assert.match(installer, /https:\/\/desktop\.docker\.com\/win\/main\/amd64\//);
});

test("Windows prerequisite installer verifies vendor installers and Node.js checksum", () => {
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

test("Node.js detection probes all executable candidates and verifies each directly", () => {
  assert.match(installer, /function Get-NodeExecutableCandidates/);
  assert.match(installer, /Get-Command node -CommandType Application -All/);
  assert.match(installer, /Join-Path \$env:ProgramFiles "nodejs\\node\.exe"/);
  assert.match(installer, /Join-Path \$env:ProgramW6432 "nodejs\\node\.exe"/);
  assert.match(installer, /\& \$candidate --version 2>&1/);
  assert.match(installer, /Node\.js candidate failed verification/);
  assert.match(installer, /Verified Node\.js executable/);
  assert.match(installer, /DetectedNodeExecutablePath/);
});

test("Node.js detection logs PowerShell architecture and candidate diagnostics", () => {
  assert.match(installer, /process architecture:/);
  assert.match(installer, /ProgramW6432:/);
  assert.match(installer, /No working Node\.js executable was detected/);
});

test("installer verifies Node.js, Docker CLI, and shortcut after installation", () => {
  assert.match(installer, /Node\.js installation completed but verification failed/);
  assert.match(installer, /dockerVersionOutput = & \$dockerCliPath --version/);
  assert.match(installer, /Verified Docker CLI/);
  assert.match(installer, /Get-DockerCliPath -DesktopPath \$dockerDesktopPath/);
  assert.match(installer, /PublisherPattern "Docker,\? Inc"/);
  assert.match(installer, /Test-Path -LiteralPath \$desktopShortcut -PathType Leaf/);
  assert.doesNotMatch(installer, /Verified Node\.js executable signature/);
});

test("installer handles reboot-required setup without pretending prerequisites are ready", () => {
  assert.match(installer, /ExitCode -eq 3010/);
  assert.match(installer, /Restart Windows, then run Install-Kontrolled\.cmd again/);
});

test("installer asks before installing and preserves existing setup", () => {
  assert.match(installer, /Type YES to proceed/);
  assert.match(installer, /Install-Kontrolled-Shortcut\.ps1/);
  assert.match(installer, /3010/);
  assert.doesNotMatch(installer, /Remove-Item[^\n]*\.env/i);
});

test("single-file bootstrap downloads official repository archive and installs to stable app directory", () => {
  assert.match(bootstrap, /https:\/\/github\.com\/\$Repository\/archive\/refs\/heads\/main\.zip/);
  assert.match(bootstrap, /LOCALAPPDATA.*Kontrolled/);
  assert.match(bootstrap, /Expand-Archive/);
  assert.match(bootstrap, /platform\\scripts\\Install-Kontrolled\.ps1/);
});

test("single-file bootstrap preserves existing local environment configuration", () => {
  assert.match(bootstrap, /Preserving the existing local \.env configuration/);
  assert.match(bootstrap, /Copy-Item -LiteralPath \$savedEnv/);
});

test("setup skips the confirmation and vendor installation when prerequisites are already present", () => {
  assert.match(installer, /if \(\$needsNode -or \$needsDocker\)/);
  assert.match(installer, /already installed\. Skipping all prerequisite downloads and installations/);
  assert.match(installer, /Install missing prerequisites\? Type YES to proceed/);
});

test("setup launches Kontrolled directly after prerequisite checks", () => {
  assert.match(installer, /Start-Kontrolled\.ps1/);
  assert.match(installer, /Starting Kontrolled services and opening the Automation Builder/);
  assert.doesNotMatch(installer, /Launching Docker Desktop\. Complete any first-run setup prompts/);
});

test("every setup run checks GitHub for current Kontrolled app files", () => {
  assert.match(bootstrap, /Existing Kontrolled installation detected\. Checking GitHub for the latest app files/);
  assert.match(bootstrap, /https:\/\/github\.com\/\$Repository\/archive\/refs\/heads\/main\.zip/);
  assert.match(bootstrap, /Kontrolled app files updated to the latest main branch/);
});

test("updater preserves local configuration and stops the old Companion before replacing files", () => {
  assert.match(bootstrap, /Preserving the existing local \.env configuration/);
  assert.match(bootstrap, /Stopping the existing local Companion before updating app files/);
  assert.match(bootstrap, /Stop-Process -Id \$process\.ProcessId/);
  assert.match(bootstrap, /Move-Item -LiteralPath \$AppRoot -Destination \$backupRoot/);
  assert.match(bootstrap, /Restored the previous Kontrolled app files after the update failed/);
});

test("updater falls back to the existing version when update download fails", () => {
  assert.match(bootstrap, /Update unavailable; starting the existing Kontrolled version instead/);
  assert.match(bootstrap, /Existing Kontrolled version launched without updating/);
});


test("Windows startup always uses the Docker Desktop CLI by absolute path", () => {
  assert.match(launcher, /function Get-DockerCliPath/);
  assert.ok(launcher.includes('Using Docker CLI: $DockerCliPath'));
  assert.ok(launcher.includes('& $DockerCliPath info'));
  assert.ok(launcher.includes('& $DockerCliPath compose -f $ComposeFile up -d'));
  assert.ok(!launcher.includes('docker info') && !launcher.includes('docker compose'));
  assert.match(launcher, /Never fall back to the Windows System32 docker shim/);
});

test("Docker CLI resolver never trusts the Windows PATH shim", () => {
  assert.ok(installer.includes('Do not use Get-Command docker as a fallback'));
  assert.ok(!installer.includes('Get-Command docker -CommandType Application'));
});

test("Kontrolled.exe is installed as the single stable launcher and checks for updates", () => {
  assert.match(bootstrap, /Kontrolled\.exe/);
  assert.ok(bootstrap.includes('/releases/download/windows-setup/Kontrolled.exe'));
  assert.match(bootstrap, /Kontrolled launcher is up to date/);
  assert.match(bootstrap, /A newer Kontrolled launcher is available/);
  assert.ok(bootstrap.includes('Get-FileHash -LiteralPath $StableExecutable'));
  assert.match(bootstrap, /Installed the single Kontrolled\.exe launcher/);
});

test("desktop shortcut launches Kontrolled.exe directly rather than a second PowerShell launcher", () => {
  assert.ok(shortcut.includes('Kontrolled.exe'));
  assert.match(shortcut, /\$Shortcut\.TargetPath = \$Launcher/);
  assert.doesNotMatch(shortcut, /\$Shortcut\.TargetPath = "powershell\.exe"/);
  assert.match(shortcut, /Update and start Kontrolled/);
});
