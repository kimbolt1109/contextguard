import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

/**
 * Bundles the app into the one file Forge runs (see docs/adr/004). Forge's own bundler
 * cannot resolve the `@/` paths, and it uploads this folder as it is, so every dependency
 * has to be inside the file.
 */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  ssr: { noExternal: true },
  build: {
    ssr: "src/index.ts",
    outDir: "dist",
    emptyOutDir: true,
    target: "node22",
    minify: false,
    commonjsOptions: { include: [/node_modules/u, /packages\/core/u] },
    rollupOptions: { output: { format: "cjs", entryFileNames: "index.cjs" } },
  },
});
