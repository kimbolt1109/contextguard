import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // The core package is CommonJS and linked, so Vite converts it only when told to. `force`
  // makes a restart pick up a new build of it.
  optimizeDeps: { include: ["@contextguard/core"], force: true },
  // During development the screens talk to the local server of apps/forge.
  server: { proxy: { "/api": `http://127.0.0.1:${process.env.APP_PORT ?? "3001"}` } },
  build: {
    commonjsOptions: {
      include: [/packages[\\/]core/, /node_modules/],
    },
  },
});
