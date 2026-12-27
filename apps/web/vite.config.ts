import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

import { buildInfo } from "../../scripts/build-info.mjs";

// Keep WharfKit's binary base64 conversions on Buffer in both dev and production.
const inject = { Buffer: ["buffer/", "Buffer"] as [string, string] };

export default defineConfig({
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo),
  },
  plugins: [react()],
  test: {
    // Component tests mount pages directly, outside App's lazy route boundary.
    setupFiles: ["./src/app/i18n/route-messages.ts"],
  },
  optimizeDeps: {
    needsInterop: ["react-jdenticon"],
    rolldownOptions: { transform: { inject } },
  },
  build: {
    outDir: "build",
    rolldownOptions: {
      transform: { inject },
      output: {
        codeSplitting: {
          // Split only static entry dependencies. Keep the rest of the shell
          // together so shared helpers don't each need a separate preload.
          groups: [
            {
              name: "framework",
              tags: ["$initial"],
              test: /node_modules[\\/](react|react-dom|react-router|i18next|react-i18next)[\\/]/,
            },
            { name: "shell", tags: ["$initial"] },
          ],
        },
      },
      checks: {
        eval: false,
      },
    },
  },
});
