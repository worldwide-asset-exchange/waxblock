/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    nodePolyfills({
      // Whether to polyfill `node:` protocol imports.
      protocolImports: true,
    }),
    react(),
  ],
  optimizeDeps: {
    // Preserve Highcharts' ESM series registration order in the dev server.
    exclude: ["highcharts"],
    needsInterop: ["react-jdenticon"],
  },
  test: {
    // Highcharts 13.0 uses extensionless ESM imports that Node cannot resolve directly.
    server: { deps: { inline: ["@highcharts/react", "highcharts"] } },
  },
  build: {
    outDir: "build",
    sourcemap: true,
    rolldownOptions: {
      checks: {
        eval: false,
      },
    },
  },
});
