import { closest, createMatcher, rank, similarity } from "./index.js";

// Assigning the global by hand avoids the module wrapper that the bundler's
// `globalName` option adds, which is about a fifth of the gzipped script.
Object.assign(globalThis, {
  simila: { closest, createMatcher, rank, similarity },
});
