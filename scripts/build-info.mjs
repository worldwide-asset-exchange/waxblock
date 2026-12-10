import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const { version } = createRequire(import.meta.url)("../package.json");

function getCommit() {
  const commit = process.env.APP_COMMIT?.trim();
  if (commit && /^[a-f0-9]{7,64}$/i.test(commit)) return commit.slice(0, 7);

  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: new URL("../", import.meta.url),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .slice(0, 7);
  } catch {
    return null;
  }
}

export const buildInfo = { version, commit: getCommit() };
