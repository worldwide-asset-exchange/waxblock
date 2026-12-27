import { fileURLToPath } from "node:url";

import { build, preview } from "vite";

// Use the web app's Vite config, but never write wallet doubles into its release build.
const root = "apps/web";
const outDir = "cache/browser-build";
await build({
  root,
  envDir: false,
  envPrefix: "BROWSER_FIXTURE_",
  logLevel: "error",
  resolve: {
    alias: [
      {
        find: /^@wharfkit\/(session|web-ui|wallet-plugin-.+)$/,
        replacement: fileURLToPath(new URL("./wallet.ts", import.meta.url)),
      },
    ],
  },
  build: { outDir },
});
await preview({
  root,
  configFile: false,
  build: { outDir },
  preview: {
    host: "127.0.0.1",
    port: Number(process.env.PORT),
    strictPort: true,
  },
});
