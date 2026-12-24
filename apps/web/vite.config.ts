import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";

import { buildInfo } from "../../scripts/build-info.mjs";

// https://vitejs.dev/config/
export default defineConfig({
  define: {
    __BUILD_INFO__: JSON.stringify(buildInfo),
  },
  plugins: [
    nodePolyfills({
      // Whether to polyfill `node:` protocol imports.
      protocolImports: true,
    }),
    react(),
  ],
  optimizeDeps: {
    needsInterop: ["react-jdenticon"],
  },
  build: {
    outDir: "build",
    rolldownOptions: {
      checks: {
        eval: false,
      },
    },
  },
});
