import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const distDir = resolve("dist");
const outDir = resolve("demo/lib");
const files = ["index.js"];

await mkdir(outDir, { recursive: true });
await Promise.all(
  files.map((file) => copyFile(resolve(distDir, file), resolve(outDir, file))),
);

console.log(`Copied ${files.join(", ")} to demo/lib/`);
