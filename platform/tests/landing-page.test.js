import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const html = readFileSync(resolve(root, "index.html"), "utf8");
const css = readFileSync(resolve(root, "style.css"), "utf8");
const js = readFileSync(resolve(root, "script.js"), "utf8");

test("landing page local assets exist", () => {
  const references = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
    .map((match) => match[1])
    .filter((value) => !/^(?:https?:|#|mailto:|tel:|data:)/.test(value));
  for (const reference of references) {
    assert.ok(existsSync(resolve(root, reference)), `Missing local asset: ${reference}`);
  }
});

test("landing page IDs are unique and script ID lookups exist", () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, "HTML contains duplicate IDs");
  const scriptIds = [...js.matchAll(/getElementById\(["']([^"']+)["']\)/g)]
    .map((match) => match[1]);
  for (const id of scriptIds) {
    assert.ok(ids.includes(id), `script.js references missing element #${id}`);
  }
});

test("interactive demo has matching controls and all three scenarios", () => {
  for (const name of ["email", "form", "calendar"]) {
    assert.match(html, new RegExp(`data-demo-example=["']${name}["']`));
    assert.match(js, new RegExp(`^\\s*${name}: \\{`, "m"));
  }
  for (const id of ["demoPrompt", "demoFlow", "demoStepCount"]) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }
});

test("hero layout has a working heading rule and mobile breakpoint", () => {
  assert.ok(css.includes(".hero-copy h1 {"));
  assert.ok(css.includes("@media(max-width:760px)"));
  assert.match(html, /class=["']hero-layout["']/);
  assert.match(html, /class=["']interactive-demo["']/);
});

test("stylesheet braces are balanced", () => {
  let depth = 0;
  for (const character of css) {
    if (character === "{") depth += 1;
    if (character === "}") depth -= 1;
    assert.ok(depth >= 0, "Unexpected closing CSS brace");
  }
  assert.equal(depth, 0, "Unclosed CSS block");
});


test("release countdown targets April 1, 2027", () => {
  assert.match(html, /Kontrolled releases <em>April 1, 2027\.<\/em>/);
  assert.match(html, /Countdown to April 1, 2027/);
  assert.match(js, /new Date\(2027, 3, 1, 0, 0, 0, 0\)/);
});


test("Windows one-click launcher runs services in the background and records diagnostics", () => {
  const scripts = resolve(root, "platform", "scripts");
  const launcher = readFileSync(resolve(scripts, "Start-Kontrolled.ps1"), "utf8");
  const installer = readFileSync(resolve(scripts, "Install-Kontrolled-Shortcut.ps1"), "utf8");
  assert.match(installer, /\$Shortcut\.TargetPath = \$Launcher/);
  assert.match(launcher, /& \$DockerCliPath compose -f \$ComposeFile up -d/);
  assert.match(launcher, /-WindowStyle Hidden/);
  assert.match(launcher, /companion-error\.log/);
  assert.match(launcher, /launcher\.log/);
  assert.match(launcher, /127\.0\.0\.1:5678\/healthz/);
  assert.match(launcher, /127\.0\.0\.1:4317\/health/);
  assert.match(launcher, /Start-Process \$DashboardUrl/);
  assert.doesNotMatch(launcher, /cmd\.exe/);
});
