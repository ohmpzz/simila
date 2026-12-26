# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-26

First public release.

### Added

- `similarity` scores how alike two texts are, from 0 to 1. It handles typos, swapped letters, reordered words, and different encodings of Thai vowels.
- `closest` and `rank` search a list of names.
- `createMatcher` prepares a list once, to match many names against it quickly.
- `clean` option to change texts before they are compared.
- `checkNumbers` option to keep apart names whose numbers differ.
- `minScore` option to leave out weak matches.
- `maxLength` option. Texts over 1,000 characters throw a `RangeError` by default.
- ESM, CommonJS, and browser builds with TypeScript types.
