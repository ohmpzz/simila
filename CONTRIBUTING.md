# Contributing to simila

Thank you for considering contributing to `simila`!

## Development Setup

```bash
pnpm install
```

## Useful Scripts

- `pnpm run test` — Run unit tests
- `pnpm run test:coverage` — Run tests with coverage report
- `pnpm run typecheck` — Type-check with TypeScript
- `pnpm run lint` — Check formatting and lint rules with Biome
- `pnpm run lint:fix` — Auto-fix formatting and lint issues
- `pnpm run build` — Build ESM, CJS, IIFE, and `.d.ts` outputs into `dist/`
- `pnpm run check:dist` — Check the built files and the CDN hash in the README (build first)
- `node eval/compare.mjs` — Compare ranking quality with simpler measures (build first)
- `node eval/lists.mjs` — Match generated lists and count right and wrong matches; add `--examples` to see mistakes (build first)
- `node eval/names.mjs` — Count wrong and missed name matches at several `minScore` values; add `--pairs` to list every score (build first)
- `pnpm run bench` — Build, then compare size and speed with other packages (takes about a minute; `node bench/index.mjs names` runs one group; first run `pnpm --dir bench install`)

## Pull Requests

1. Fork the repository and create a feature branch.
2. Add or update tests for your changes.
3. Make sure `pnpm run lint`, `pnpm run typecheck`, `pnpm run test`, `pnpm run build`, and `pnpm run check:dist` all pass.
4. Open a pull request describing your changes clearly.
