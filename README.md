# simila

[![npm version](https://img.shields.io/npm/v/simila)](https://www.npmjs.com/package/simila)
[![CI](https://github.com/ohmpzz/simila/actions/workflows/ci.yml/badge.svg)](https://github.com/ohmpzz/simila/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/simila)](./LICENSE)

Match names that are spelled differently in two places, such as a spreadsheet and a database. Works with Thai and English, and has no dependencies.

simila ช่วยจับคู่ชื่อเดียวกันที่สะกดไม่ตรงกันในข้อมูลสองที่ เช่น ใน Excel กับในฐานข้อมูล ใช้ได้ทั้งภาษาไทยและอังกฤษ ไม่ต้องลงไลบรารีอื่นเพิ่ม คะแนนอยู่ระหว่าง 0 (ไม่คล้ายเลย) ถึง 1 (ข้อความเดียวกัน) ถ้าแค่พิมพ์ผิด ตัวอักษรหรือคำสลับที่ หรือเว้นวรรคต่างกัน คะแนนก็ยังสูงอยู่

```ts
import { closest, createMatcher, rank, similarity } from "simila";

// Typos
similarity("Katherine Jones", "Katharine Jones"); // 0.9285714285714286
similarity("recieve", "receive"); // 0.8571428571428572, two letters swapped
similarity("กรุงเทพมหานคร", "กรุงเทพมหานคน"); // 0.9230769230769231

// Word order
similarity("John Smith", "Smith, John"); // 0.95
similarity("สมชาย ใจดี", "ใจดี สมชาย"); // 0.95

// Spacing and punctuation
similarity("ice cream", "icecream"); // 1
similarity("hello", "hello!!!!!"); // 0.95

// The same Thai word typed in two ways
similarity("น้ำใส", "นํ้าใส"); // 1

// Letter case counts, unless you clean it first
similarity("BLUE RIVER", "blue river"); // 0
similarity("BLUE RIVER", "blue river", { clean: (text) => text.toLowerCase() }); // 1

// Different numbers can mean different items
similarity("iPhone 15 Pro", "iPhone 14 Pro"); // 0.9090909090909091
similarity("iPhone 15 Pro", "iPhone 14 Pro", { checkNumbers: true }); // 0

// Different names
similarity("John Smith", "David Lee"); // 0

// Search a list
const fruits = ["apple", "banana", "orange"];
closest("banan", fruits);
// { text: "banana", score: 0.8333333333333334, index: 1 }

rank("banan", fruits); // best match first
// [
//   { text: "banana", score: 0.8333333333333334, index: 1 },
//   { text: "orange", score: 0.33333333333333337, index: 2 },
//   { text: "apple", score: 0, index: 0 },
// ]

createMatcher(fruits).closest("ornage"); // for repeated searches
// { text: "orange", score: 0.8333333333333334, index: 2 }
```

Scores go from 0 (nothing alike) to 1 (same text). Typos, swapped letters, reordered words, and different spacing all still score high.

Every function and option:

```ts
import { closest, createMatcher, rank, similarity } from "simila";

const names = ["Sara Leigh", "Ms. Sarah Leigh", "David Lee"];

// closest: the best match
closest("Sarah Leigh", names); // { text: "Sara Leigh", score: 0.9, index: 0 }

// rank: every candidate, most alike first
rank("Sarah Leigh", names);
// [
//   { text: "Sara Leigh", score: 0.9, index: 0 },
//   { text: "Ms. Sarah Leigh", score: 0.8636363636363635, index: 1 },
//   { text: "David Lee", score: 0.30000000000000004, index: 2 },
// ]

// createMatcher: search the same list many times
const matcher = createMatcher(names, { minScore: 0.85 });
matcher.closest("Sarah Leigh"); // { text: "Sara Leigh", score: 0.9, index: 0 }
matcher.rank("Sarah Leigh");
// [
//   { text: "Sara Leigh", score: 0.9, index: 0 },
//   { text: "Ms. Sarah Leigh", score: 0.8636363636363635, index: 1 },
// ]

// minScore: leave out weak matches (not used by similarity)
closest("Northwind", names, { minScore: 0.85 }); // undefined

// clean: change what is compared, keep the original text in the result
const clean = (text: string) => text.toLowerCase().replace("ms.", "");
closest("SARAH LEIGH", names, { clean }); // { text: "Ms. Sarah Leigh", score: 1, index: 1 }

// checkNumbers: score 0 when the numbers differ
similarity("iPhone 15 Pro", "iPhone 14 Pro", { checkNumbers: true }); // 0

// maxLength: throw a RangeError for longer texts (default 1000)
similarity("Sarah Leigh", "Sara Leigh", { maxLength: 5 }); // RangeError
```

## What it is for

Use it to find short texts that probably mean the same thing but are spelled differently, then use the matches to clean up your data:

| Find                                            | Then                                    |
| ----------------------------------------------- | --------------------------------------- |
| Customers entered twice                         | Merge them into one record              |
| The same product in several shops               | Compare prices                          |
| Spreadsheet companies that are in your database | Add the database ID to each row         |
| Provinces or categories typed by hand           | Replace them with the standard spelling |
| A misspelled word                               | Suggest "Did you mean...?"              |

The matches are likely, not certain. Have someone [check them](#check-before-you-merge) before a change that is hard to undo, such as merging customers.

## Installation

```bash
# npm
npm install simila

# pnpm
pnpm add simila

# Yarn
yarn add simila

# Bun
bun add simila
```

It also works with Deno (`deno add npm:simila`), and includes TypeScript types. CommonJS projects can use `require("simila")`.

To use it in a web page without a build step:

```html
<script
  src="https://unpkg.com/simila@1.0.0/dist/index.global.js"
  integrity="sha384-YMGcGfqgKOHs8gTA6RmjgGGwIq/8QlaZiSwD6VuC1/6lZa9rfFqMFB0pF6cz7O9q"
  crossorigin="anonymous"
></script>
<script>
  simila.similarity("form", "from"); // 0.75
</script>
```

## Match two lists

```ts
import { createMatcher } from "simila";

const fromExcel = ["บจก. เอบีซี", "BLUE RIVER LIMITED", "Northwind"];
const fromDatabase = ["Blue River Limited", "บริษัท สยาม จำกัด", "บริษัท เอบีซี จำกัด"];

const clean = (name: string) =>
  name.toLowerCase().replace(/บริษัท|บจก\.|จำกัด/g, "");

const matcher = createMatcher(fromDatabase, { clean, minScore: 0.85 });

for (const name of fromExcel) {
  const match = matcher.closest(name);
  console.log(name, "=>", match?.text ?? "no match");
}
// บจก. เอบีซี => บริษัท เอบีซี จำกัด
// BLUE RIVER LIMITED => Blue River Limited
// Northwind => no match
```

`createMatcher` prepares the database names once, so matching many names is much faster than calling `closest` for each one.

`match.index` is the position in `fromDatabase`, so you can look up the full record. Two names can match the same record. If each record should be used once, check for repeats afterwards.

### Remove words that many names share

`clean` changes only what is compared. The result still contains your original text.

It matters most for company names. Without it, `บริษัท เอบีซี จำกัด` scores 0.65 against `บริษัท สยาม จำกัด`, a different company, and only 0.44 against `บจก. เอบีซี`. With the `clean` above, the scores are 0 and 1.

Letter case counts, so lowercase the text in `clean` unless case matters to you. Titles such as `Mr.` and `นาย` are also worth removing.

If `clean` leaves no letters or digits, the original text is compared. Otherwise every name made only of removed words would match every other one.

### Choose a `minScore`

Start with 0.85, then try it on pairs you have already matched by hand. Raise it if you see wrong matches, and lower it if real matches are missing.

This is what changed in a test with generated lists, using `clean` for all three and `checkNumbers` for products. Each group had 1,750 names to find and 750 that were not in the database:

| `minScore` | People: found / wrong | Companies: found / wrong | Products: found / wrong |
| ---------- | --------------------- | ------------------------ | ----------------------- |
| 0.8        | 1,610 / 234           | 1,716 / 99               | 1,714 / 159             |
| 0.85       | 1,482 / 131           | 1,645 / 50               | 1,665 / 21              |
| 0.9        | 1,124 / 78            | 1,331 / 22               | 1,573 / 11              |

The names are made up and many are alike on purpose, so expect different counts with your own data. The code is in [`eval/lists.mjs`](https://github.com/ohmpzz/simila/blob/main/eval/lists.mjs).
Short names need extra care because one letter changes their score a lot: `cat` and `cut` score 0.67.

Without `minScore`, `closest` always returns its best candidate, even a poor one.

### Check before you merge

A high score means the spelling is close. It can still be a different item:

| Texts                                        | Score |
| -------------------------------------------- | ----- |
| `iPhone 15 Pro 256GB`, `iPhone 14 Pro 256GB` | 0.94  |
| `INV-10023`, `INV-10032`                     | 0.89  |
| `บริษัท เอบีซี จำกัด`, `บริษัท เอบีดี จำกัด`           | 0.94  |

Compare an ID, tax number, or phone number as well when you have one, or have someone review the matches.

### Match products and codes

Turn on `checkNumbers` when a different number means a different item:

```ts
const options = { checkNumbers: true };

similarity("iPhone 15 Pro 256GB", "iPhone 14 Pro 256GB", options); // 0
similarity("iPhone 15 Pro 256GB", "iPhone 15 Pro", options); // 0.77 (rounded)
```

The score is 0 when each text has a number that the other lacks. A number missing from only one text is allowed, because lists often leave out details. That also means `iPad Air` can still match `iPad Air 2`.

`1,500` and `1500` count as the same number, and so do `1.50` and `1.5`. Units are not converted, so `1.5 L` and `1500 ml` score 0. Leave the option off if the numbers themselves may contain typos.

### Send close calls to a reviewer

When two candidates score almost the same, the best one may be wrong. Use `rank` to compare the first two:

```ts
import { rank } from "simila";

const customers = ["Sara Leigh", "Ms. Sarah Leigh", "David Lee"];
const [best, second] = rank("Sarah Leigh", customers);

best.text; // "Sara Leigh", 0.90
second.text; // "Ms. Sarah Leigh", 0.86

const isClear = best.score >= 0.85 && best.score - (second?.score ?? 0) >= 0.05;
// false, so ask someone to choose
```

A larger lead sends more names to review. In the test above, a lead of 0.05 at `minScore` 0.85 cut wrong matches for people from 131 to 87 and lost 20 right ones.

## What it does not do

- It compares spelling, not meaning. "car" and "automobile" score 0. To find related articles or products, use embeddings.
- It is not made for search boxes where people type part of a name. `iphone` scores only 0.46 against `iphone 15 pro max 256gb`.
- It does not read Excel or CSV files. Load them with another package and pass in the names.
- It is not made for long documents. Time grows with the product of the two text lengths. To find words inside documents, use full-text search.
- It finds reordered words only when something separates them. Thai is usually written without spaces, so split it first:

  ```ts
  const segmenter = new Intl.Segmenter("th", { granularity: "word" });
  const spaced = (text: string) =>
    Array.from(segmenter.segment(text), (part) => part.segment).join(" ");

  similarity("กาแฟเย็น", "เย็นกาแฟ"); // 0
  similarity(spaced("กาแฟเย็น"), spaced("เย็นกาแฟ")); // 0.95
  ```

## API

### `similarity(a, b, options?)`

Returns a number from `0` to `1`. Swapping `a` and `b` gives the same score.

### `closest(query, candidates, options?)`

Returns the best `Match`, or `undefined` if `candidates` is empty or none reaches `minScore`. The earlier candidate wins a tie.

### `rank(query, candidates, options?)`

Returns every candidate as a `Match`, most alike first. Ties keep their input order. With `minScore`, candidates that score lower are left out.

### `createMatcher(candidates, options?)`

Returns a `Matcher` with `closest(query)` and `rank(query)`. They give the same results as the functions above. Use it when you search the same list more than once. Later changes to `candidates` have no effect on it.

### Types

```ts
interface Matcher {
  closest(query: string): Match | undefined;
  rank(query: string): Match[];
}

interface Match {
  text: string; // the candidate, unchanged
  score: number; // 0 to 1
  index: number; // position in the input array
}

interface Options {
  clean?: (text: string) => string; // runs on each text before comparing
  checkNumbers?: boolean; // default false
  maxLength?: number; // default 1000
}

// rank, closest, and createMatcher
interface SearchOptions extends Options {
  minScore?: number; // default 0
}
```

Every function throws a `RangeError` if a text is longer than `maxLength`, counted as `text.length` before and after `clean`. The limit stops a very long text from blocking your process. Raise it only for input you trust. `Infinity` turns it off. The number of candidates is not limited.

### Whitespace and punctuation

Whitespace is ignored, so `ice cream` and `icecream` score 1. Extra punctuation around words costs at most 0.05: `hello` and `hello!!!!!` score 0.95.

Punctuation between two digits is part of the number. `2026-01-02` and `2026-02-01` score 0.8, because swapping the day and month makes a different date.

## Benchmarks

Measured on December 26, 2026, with Node.js 24.21.0 on an Intel Core Ultra 9 285. "Correct" is how often the package scored the right text above a similar wrong one. The sets are small and picked by hand, so they do not show general accuracy.

| Package               | Reordered words | Thai | Searches of 1,000 names per second | Size (gzip) |
| --------------------- | --------------- | ---- | ---------------------------------: | ----------: |
| `simila`              | 4/4             | 4/5  |                              5,323 | 1,801 bytes |
| `string-similarity`   | 4/4             | 3/5  |                                940 |   463 bytes |
| `fastest-levenshtein` | 0/4             | 2/5  |                             10,193 |   704 bytes |
| `damerau-levenshtein` | 0/4             | 2/5  |                                348 |   371 bytes |

If your texts never have reordered words or Thai, `fastest-levenshtein` is smaller and faster. On texts of 1,000 characters, `string-similarity` is the fastest of the four.

The [`bench`](https://github.com/ohmpzz/simila/tree/main/bench) folder has the code and more cases.

## How it works

`simila` calculates two scores and returns the higher one.

The character score is `1 - distance / length of the longer text`. The distance is the [optimal string alignment distance](https://en.wikipedia.org/wiki/Damerau%E2%80%93Levenshtein_distance), which counts insertions, deletions, substitutions, and swaps of adjacent characters. It is computed with bit operations, 32 characters at a time.

The word score pairs each word with its most similar unused word in the other text. It is multiplied by 0.95, so reordered words never score as high as identical text.

Before comparing, `simila` normalizes both texts to Unicode NFC and unifies alternative encodings of the Thai vowels ำ and แ. Zero width spaces count as whitespace. It compares code points, so one wrong tone mark counts as one edit.

`1 - similarity` is not a true metric because the triangle inequality does not hold, so do not use it with metric trees.

## License

[MIT](./LICENSE) © [Ohm Piromrak](https://github.com/ohmpzz)

## References

The code is written from the published ideas below, not ported from another library.

- Damerau, F. J. (1964). [A technique for computer detection and correction of spelling errors](https://doi.org/10.1145/363958.363994). _Communications of the ACM_, 7(3), 171-176. Source of the four typo types counted here: a wrong, missing, or extra letter, or one swap of adjacent letters.
- Wagner, R. A., & Fischer, M. J. (1974). [The string-to-string correction problem](https://doi.org/10.1145/321796.321811). _Journal of the ACM_, 21(1), 168-173. The dynamic programming table used to compute the distance. Optimal string alignment adds the swap case to it.
- Hyyrö, H. (2003). A bit-vector algorithm for computing Levenshtein and Damerau edit distances. _Nordic Journal of Computing_, 10(1), 29-39. The bit-parallel form of that table, including swaps.
- Monge, A. E., & Elkan, C. P. (1996). [The field matching problem: Algorithms and applications](https://aaai.org/papers/kdd96-044-the-field-matching-problem-algorithms-and-applications/). _KDD-96_. Background for scoring a text by matching its words. `simila` differs by using each word at most once and weighting pairs by length, which keeps the score symmetric.
- Cohen, W. W., Ravikumar, P., & Fienberg, S. E. (2003). [A comparison of string distance metrics for name-matching tasks](https://courses.cs.washington.edu/courses/cse590q/04au/papers/Cohen03.pdf). _IJCAI-03 workshop_. Its best performer combined word-level and character-level scoring. That method also weights words by TF-IDF, which needs a corpus, so `simila` leaves it out.
- Unicode Consortium. [UAX #15: Unicode normalization forms](https://www.unicode.org/reports/tr15/). Defines NFC.

The 0.95 factor for reordered words and the 0.5 minimum for pairing two words are this library's own choices and do not come from these papers.
