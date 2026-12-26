import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: ["src/index.ts"],
    format: ["esm", "cjs"],
    dts: true,
    splitting: false,
    minify: true,
    sourcemap: true,
    clean: true,
    target: "es2020",
    outExtension({ format }) {
      return {
        js: format === "cjs" ? ".cjs" : ".js",
      };
    },
  },
  {
    entry: { index: "src/global.ts" },
    format: ["iife"],
    minify: true,
    sourcemap: true,
    target: "es2020",
    outExtension() {
      return {
        js: ".global.js",
      };
    },
  },
]);
