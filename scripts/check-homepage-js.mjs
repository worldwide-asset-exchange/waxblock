import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { init, parse } from "es-module-lexer";
import { Parser } from "htmlparser2";

// See CONTRIBUTING.md for the measured mainnet baseline and update policy.
const budgets = { raw: 768_000, gzip: 250_000 };
const build = "apps/web/build";
const origin = "https://waxblock.invalid";

function measureHomepage() {
  const paths = new Set();
  let hasEntry = false;

  function addAsset(reference, parent = "/") {
    const url = new URL(reference, origin + parent);
    if (url.origin !== origin) return false;
    paths.add(url.pathname);
    return true;
  }

  new Parser({
    onopentag(tag, { src, href, rel, as }) {
      if (tag === "script" && src && addAsset(src)) hasEntry = true;
      if (
        tag === "link" &&
        rel?.toLowerCase().split(/\s+/).includes("modulepreload") &&
        href &&
        (!as || as.toLowerCase() === "script")
      ) {
        addAsset(href);
      }
    },
  }).end(readFileSync(join(build, "index.html"), "utf8"));

  if (!hasEntry) throw new Error("No local script entry found in index.html.");

  const totals = { raw: 0, gzip: 0 };
  // Set iteration also visits newly added static imports, once per asset.
  for (const path of paths) {
    const source = readFileSync(join(build, path));
    const raw = source.length;
    const gzip = gzipSync(source, { level: 6 }).length;
    console.log(`  ${path}  ${raw} B raw, ${gzip} B gzip`);
    totals.raw += raw;
    totals.gzip += gzip;

    const [imports] = parse(source.toString(), path);
    for (const specifier of imports) {
      if (specifier.d === -1) addAsset(specifier.n, path);
    }
  }
  return totals;
}

try {
  await init;
  console.log("Initial homepage JavaScript");
  const totals = measureHomepage();
  for (const [metric, limit] of Object.entries(budgets)) {
    const actual = totals[metric];
    const delta = actual - limit;
    console.log(
      `${metric}: ${actual} B / ${limit} B (${Math.abs(delta)} B ${delta > 0 ? "over" : "remaining"})`,
    );
    if (delta > 0) process.exitCode = 1;
  }
  if (process.exitCode) {
    console.error(
      "Homepage JS budget exceeded. Check new eager imports and module preloads. Keep other routes, charts and wallet code lazy. See CONTRIBUTING.md before changing limits.",
    );
  }
} catch (error) {
  console.error(`Cannot measure homepage JS: ${error.message}`);
  console.error(
    "Run npm run build --workspace=apps/web, then npm run check:homepage.",
  );
  process.exitCode = 1;
}
