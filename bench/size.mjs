// Prints the minified and gzipped size of each package, dependencies included.
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

// [file, the one function that compares two texts]
// CommonJS packages have no such name, because bundlers include all of them.
const entries = {
  simila: ["../dist/index.js", "similarity"],
  "fastest-levenshtein": ["fastest-levenshtein/esm/mod.js", "distance"],
  "damerau-levenshtein": ["damerau-levenshtein"],
  "string-similarity": ["string-similarity"],
};

async function sizeOf(input, format) {
  const { outputFiles } = await build({
    ...input,
    bundle: true,
    minify: true,
    format,
    write: false,
  });
  return gzipSync(outputFiles[0].contents, { level: 9 }).length;
}

const bytes = (size) => `${size.toLocaleString("en-US").padStart(5)} bytes`;

console.log(
  `Size (minified + gzip)${"everything".padStart(12)}   compare only`,
);
for (const [name, [entry, compare]] of Object.entries(entries)) {
  const file = fileURLToPath(import.meta.resolve(entry));
  // The "cjs" format adds no wrapper code to packages that are CommonJS.
  const all = await sizeOf(
    { entryPoints: [file] },
    compare === undefined ? "cjs" : "esm",
  );
  const one =
    compare === undefined
      ? all
      : await sizeOf(
          {
            stdin: {
              contents: `export { ${compare} } from ${JSON.stringify(file)};`,
              resolveDir: import.meta.dirname,
            },
          },
          "esm",
        );
  console.log(`  ${name.padEnd(20)} ${bytes(all)}    ${bytes(one)}`);
}
