import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { buildInfo } from "../../scripts/build-info.mjs";

// Keep WharfKit's binary base64 conversions on Buffer in both dev and production.
const inject = { Buffer: ["buffer/", "Buffer"] as [string, string] };

export default defineConfig({
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo),
  },
  plugins: [react()],
  optimizeDeps: {
    needsInterop: ["react-jdenticon"],
    rolldownOptions: { transform: { inject } },
  },
  build: {
    outDir: "build",
    rolldownOptions: {
      transform: { inject },
      checks: {
        eval: false,
      },
    },
  },
});
