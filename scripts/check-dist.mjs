// Checks the built files the way users load them. Run `pnpm run build` first.
// Uses only Node.js built-ins so that it also runs on the oldest supported version.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

const script = read("dist/index.global.js");
const context = vm.createContext({});
vm.runInContext(script.toString(), context);

const builds = {
  // By package name, to check the "exports" field too.
  esm: await import("simila"),
  cjs: require("simila"),
  global: vm.runInContext("simila", context),
};
for (const [name, build] of Object.entries(builds)) {
  assert.equal(build.similarity("form", "from"), 0.75, name);
  assert.equal(build.closest("aple", ["grape", "apple"]).text, "apple", name);
  assert.equal(build.createMatcher(["cat"]).closest("cut").text, "cat", name);
  assert.equal(build.rank("cat", ["dog", "cat"])[0].index, 1, name);
}

const { version } = JSON.parse(read("package.json"));
const integrity = `sha384-${createHash("sha384").update(script).digest("base64")}`;
const readme = read("README.md").toString();
for (const expected of [`simila@${version}/dist/index.global.js`, integrity]) {
  assert.ok(readme.includes(expected), `README.md must contain ${expected}`);
}

console.log(`dist works on Node.js ${process.version}`);
