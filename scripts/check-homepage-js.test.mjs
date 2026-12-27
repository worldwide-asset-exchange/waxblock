import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";

function check(t, html, scripts = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "waxblock-homepage-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const build = join(cwd, "apps/web/build");
  mkdirSync(join(build, "assets"), { recursive: true });
  writeFileSync(join(build, "index.html"), html);
  for (const [name, source] of Object.entries(scripts)) {
    writeFileSync(join(build, "assets", name), source);
  }
  return spawnSync(
    process.execPath,
    [join(import.meta.dirname, "check-homepage-js.mjs")],
    {
      cwd,
      encoding: "utf8",
    },
  );
}

const html = `
  <script type="module" src="/assets/main.js"></script>
  <link href='./assets/shared.js?v=1' crossorigin rel='modulepreload'>
`;

test("counts each entry, preload and static dependency once, gzipped separately", (t) => {
  const scripts = {
    "main.js": 'import "./shared.js"; import("./lazy.js");',
    "shared.js": 'export * from "./nested.js";',
    "nested.js": 'export const label = "WAX™";',
    "extra.js": "export default 42;",
  };
  const result = check(
    t,
    html +
      `
    <link rel="modulepreload" as="SCRIPT" href="/assets/extra.js">
    <link rel="stylesheet" href="/style.css">
    <script src="https://example.org/analytics.js"></script>
  `,
    scripts,
  );

  assert.equal(result.status, 0, result.stderr);
  const sources = Object.values(scripts);
  const raw = Buffer.byteLength(sources.join(""));
  const gzip = sources.reduce(
    (sum, source) => sum + gzipSync(source, { level: 6 }).length,
    0,
  );
  assert.ok(result.stdout.includes(`raw: ${raw} B /`));
  assert.ok(result.stdout.includes(`gzip: ${gzip} B /`));
});

// Reproducible, hard-to-compress data keeps the gzip case well below the raw limit.
const payload = createHash("shake256", { outputLength: 320_000 })
  .update("fixture")
  .digest("base64");

for (const [metric, source] of [
  ["raw", "//" + "x".repeat(2_000_000)],
  ["gzip", "//" + payload],
]) {
  test(`fails when a preload alone pushes ${metric} over budget`, (t) => {
    const result = check(t, html, {
      "main.js": "export {};",
      "shared.js": source,
    });
    assert.equal(result.status, 1);
    assert.match(result.stdout, /shared\.js/);
    assert.match(result.stdout, new RegExp(`${metric}: .* B over`));
    assert.match(result.stdout, / B remaining/);
    assert.match(result.stderr, /budget exceeded/);
  });
}

test("fails on missing entry or preload instead of reporting a smaller build", (t) => {
  const empty = check(t, "<html></html>");
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /No local script entry/);

  const missing = check(t, html, { "main.js": "export {};" });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /shared\.js/);
});
