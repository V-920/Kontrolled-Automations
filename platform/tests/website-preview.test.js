import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

const pagePath = fileURLToPath(new URL("../public/website-builder.html", import.meta.url));
const html = readFileSync(pagePath, "utf8");

test("generated website preview keeps all iframe sandbox restrictions enabled", () => {
    const iframe = html.match(/<iframe\\b[^>]*\\bid="websitePreview"[^>]*>/i)?.[0];
    assert.ok(iframe, "Website preview iframe should exist");
    assert.match(iframe, /\\bsandbox=""/i, "Preview iframe should not grant sandbox permissions");
    assert.doesNotMatch(iframe, /\\ballow-(?:scripts|forms|popups|modals|top-navigation|downloads)/i);
});

test("website preview explains its restricted behavior", () => {
    assert.match(html, /scripts, forms, popups and navigation are disabled/i);
});
