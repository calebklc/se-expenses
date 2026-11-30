import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    minify: false,
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: () => "index.js",
    },
    rollupOptions: {
      external: /(wasi|trailbase):.*/,
      preserveEntrySignatures: "strict",
    },
    target: "es2022",
  },
});
