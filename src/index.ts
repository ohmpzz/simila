/** A candidate together with how closely it resembles the query. */
export interface Match {
  /** The candidate text, exactly as passed in. */
  text: string;
  /** Similarity to the query, from `0` (nothing alike) to `1` (same text). */
  score: number;
  /** Position of the candidate in the input array. */
  index: number;
}

/** Settings accepted by every function. */
export interface Options {
  /**
   * Longest text accepted, in UTF-16 code units (`text.length`). A longer text
   * throws a `RangeError`. Time and memory grow with the product of the two
   * lengths, so raise this only for input you trust. Defaults to `1000`.
   */
  maxLength?: number | undefined;
  /**
   * Changes each text before it is compared, for example to lowercase it or to
   * remove words that many names share. Results still hold the original text.
   *
   * It receives the text in Unicode NFC, with Thai vowels in their usual
   * encoding. If no letter or digit is left, the text is compared uncleaned, so
   * that two emptied names do not count as the same. `maxLength` applies both
   * before and after.
   */
  clean?: ((text: string) => string) | undefined;
  /**
   * Scores two texts `0` when each has a number that the other lacks, such as
   * "iPhone 15" and "iPhone 14". A number missing from only one text is
   * allowed. Units are not converted. Defaults to `false`.
   */
  checkNumbers?: boolean | undefined;
}

/** Settings accepted by `rank` and `closest`. */
export interface SearchOptions extends Options {
  /** Leaves out candidates that score lower than this. Defaults to `0`. */
  minScore?: number | undefined;
}

/** Searches one list many times. Made by `createMatcher`. */
export interface Matcher {
  /** Like the `rank` function, for the list given to `createMatcher`. */
  rank(query: string): Match[];
  /** Like the `closest` function, for the list given to `createMatcher`. */
  closest(query: string): Match | undefined;
}

const DEFAULT_MAX_LENGTH = 1000;

/**
 * Applied to word-by-word scores, so that reordered words never score as high
 * as the same text in the same order.
 */
const REORDER_FACTOR = 0.95;

/** Word pairs less alike than this are treated as unrelated. */
const MIN_WORD_SCORE = 0.5;

/** Covers rounding when an upper bound is compared with a real score. */
const EPSILON = 1e-9;

const LETTER = 1;
const DIGIT = 2;
const PUNCTUATION = 3;
const SPACE = 4;

// Scratch tables indexed by code point. They cover the basic plane until a text
// needs more. `table` is all zeros between uses; `kinds` is a cache.
let table = new Int32Array(0x10000);
let kinds = new Uint8Array(0x10000);

/** Classifies a character and caches the answer. ZERO WIDTH SPACE is an invisible word break common in Thai. */
function kindOf(code: number): number {
  const char = String.fromCodePoint(code);
  let kind = LETTER;
  if (/[\s\u200B]/.test(char)) kind = SPACE;
  else if (/\p{P}/u.test(char)) kind = PUNCTUATION;
  else if (/\p{N}/u.test(char)) kind = DIGIT;
  kinds[code] = kind;
  return kind;
}

/**
 * Gives different encodings of the same visible text one form.
 *
 * NFC does not cover two Thai cases: SARA AM typed as NIKHAHIT + SARA AA
 * (with a tone mark before, between, or absent), and SARA AE typed as two SARA E.
 */
function normalize(text: string): string {
  // Everything below U+0300 is already in NFC.
  if (!/[^\0-\u02FF]/.test(text)) return text;
  return text
    .normalize("NFC")
    .replace(/\u0E4D([\u0E48-\u0E4B]?)\u0E32/g, "$1\u0E33")
    .replace(/\u0E40\u0E40/g, "\u0E41");
}

/** Horizontal state passed from one 32-row block to the next, per column. */
const carries: number[] = [];

/**
 * Optimal string alignment distance: the fewest insertions, deletions,
 * substitutions, and swaps of adjacent characters that turn one range into the
 * other, editing no substring twice.
 *
 * Uses Hyyro's bit-parallel form of the dynamic programming table: each column
 * is stored as +1/-1 steps in the bits of an integer, 32 rows at a time.
 */
function editDistance(
  a: number[],
  aStart: number,
  aEnd: number,
  b: number[],
  bStart: number,
  bEnd: number,
): number {
  if (aEnd - aStart > bEnd - bStart) {
    return editDistance(b, bStart, bEnd, a, aStart, aEnd);
  }
  let distance = bEnd - bStart;
  for (let start = aStart; start < aEnd; start += 32) {
    const end = Math.min(start + 32, aEnd);
    for (let i = start; i < end; i++) {
      (table[a[i] as number] as number) |= 1 << (i - start);
    }
    const lastRow = 1 << (end - start - 1);
    let up = -1;
    let down = 0;
    let diagonal = 0;
    let previousMatches = 0;
    // Only the last block's count is the distance of the full ranges.
    distance = aEnd - aStart;

    for (let j = bStart; j < bEnd; j++) {
      const carry = start > aStart ? (carries[j - bStart] as number) : 1;
      const carryDown = (carry >> 1) & 1;
      const matches = table[b[j] as number] as number;
      const swappable = ~diagonal & matches;
      const swaps = ((swappable << 1) | (carry >> 2)) & previousMatches;
      const x = matches | carryDown;
      diagonal = (((x & up) + up) ^ up) | x | down | swaps;
      let right = down | ~(diagonal | up);
      let left = diagonal & up;
      if (right & lastRow) distance++;
      if (left & lastRow) distance--;
      if (end < aEnd) {
        carries[j - bStart] =
          (right >>> 31) | ((left >>> 31) << 1) | ((swappable >>> 31) << 2);
      }
      right = (right << 1) | (carry & 1);
      left = (left << 1) | carryDown;
      up = left | ~(diagonal | right);
      down = right & diagonal;
      previousMatches = matches;
    }
    for (let i = start; i < end; i++) table[a[i] as number] = 0;
  }
  return distance;
}

/** Counts the characters two texts share, in any order. */
function countShared(a: number[], b: number[]): number {
  let shared = 0;
  for (let i = 0; i < a.length; i++) (table[a[i] as number] as number)++;
  for (let i = 0; i < b.length; i++) {
    const code = b[i] as number;
    // Stopping at zero leaves only the entries of `a` to reset.
    if ((table[code] as number) > 0) {
      (table[code] as number)--;
      shared++;
    }
  }
  for (let i = 0; i < a.length; i++) table[a[i] as number] = 0;
  return shared;
}

/**
 * Pairs each word with at most one word of the other text, most alike first,
 * and returns the share of characters covered by those pairs, weighted by
 * how alike each pair is.
 */
function wordScore(a: Prepared, b: Prepared): number {
  const pairs: { i: number; j: number; score: number; size: number }[] = [];
  for (let i = 0; i < a.words.length; i += 2) {
    const aStart = a.words[i] as number;
    const aEnd = a.words[i + 1] as number;
    for (let j = 0; j < b.words.length; j += 2) {
      const bStart = b.words[j] as number;
      const bEnd = b.words[j + 1] as number;
      const size = aEnd - aStart + bEnd - bStart;
      const longer = Math.max(aEnd - aStart, bEnd - bStart);
      // The length ratio is the highest score the pair could reach.
      if ((size - longer) / longer < MIN_WORD_SCORE) continue;
      const score =
        1 - editDistance(a.codes, aStart, aEnd, b.codes, bStart, bEnd) / longer;
      if (score >= MIN_WORD_SCORE) pairs.push({ i, j, score, size });
    }
  }
  pairs.sort((x, y) => y.score - x.score || y.size - x.size);

  const usedA: boolean[] = [];
  const usedB: boolean[] = [];
  let covered = 0;
  for (const { i, j, score, size } of pairs) {
    if (usedA[i] || usedB[j]) continue;
    usedA[i] = usedB[j] = true;
    covered += score * size;
  }
  return covered / (a.wordSize + b.wordSize);
}

/** A text with the work that does not depend on the other text already done. */
interface Prepared {
  text: string;
  /** Code points without whitespace. */
  codes: number[];
  /** Start and end of each word in `codes`, one after the other. */
  words: number[];
  /** Number of characters inside words. */
  wordSize: number;
  /** Empty unless `checkNumbers` is on. */
  numbers: string[];
}

/**
 * Lists the numbers in a text, written so that equal values are equal strings:
 * "1,500" and "1500", "1.50" and "1.5", "๑๕" and "15". They stay strings because
 * long codes do not fit in a JavaScript number.
 */
function numbersIn(text: string): string[] {
  const plain = text
    .replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50))
    .replace(/\d+(?:,\d+)+/g, (list) =>
      /^\d{1,3}(?:,\d{3})+$/.test(list) ? list.replace(/,/g, "") : list,
    );
  return (plain.match(/\d+(?:\.\d+)?/g) ?? []).map((number) => {
    const [whole, fraction = ""] = number.split(".") as [string, string?];
    const decimals = fraction.replace(/0+$/, "");
    return whole.replace(/^0+(?=\d)/, "") + (decimals && `.${decimals}`);
  });
}

/** Whether each list has a number that the other lacks. */
function numbersConflict(a: string[], b: string[]): boolean {
  return (
    a.some((number) => !b.includes(number)) &&
    b.some((number) => !a.includes(number))
  );
}

function checkLength(text: string, maxLength: number): void {
  // Negated so that a NaN limit rejects everything instead of allowing it.
  if (!(text.length <= maxLength)) {
    throw new RangeError(
      `Text length ${text.length} exceeds maxLength ${maxLength}`,
    );
  }
}

/**
 * Splits on whitespace and punctuation. Punctuation between two digits stays,
 * so that the parts of a date, version, or decimal cannot trade places.
 */
function prepare(
  input: string,
  { maxLength = DEFAULT_MAX_LENGTH, clean, checkNumbers }: Options = {},
): Prepared {
  checkLength(input, maxLength);
  let text = normalize(input);
  if (clean) {
    const cleaned = clean(text);
    checkLength(cleaned, maxLength);
    if (/[\p{L}\p{N}]/u.test(cleaned)) text = normalize(cleaned);
  }
  const codes: number[] = [];
  const words: number[] = [];
  let wordSize = 0;
  let start = 0;
  let previous = SPACE;
  /** Whether the last character is punctuation right after a digit. */
  let pending = false;

  // One step past the end acts as a final space, which closes the last word.
  for (let i = 0; i <= text.length; i++) {
    let code = i < text.length ? text.charCodeAt(i) : 32;
    if (code >= 0xd800 && code < 0xdc00) {
      code = text.codePointAt(i) as number;
      if (code > 0xffff) {
        i++;
        if (table.length === 0x10000) {
          table = new Int32Array(0x110000);
          kinds = new Uint8Array(0x110000);
        }
      }
    }
    const kind = kinds[code] || kindOf(code);
    const at = codes.length;
    const wasPending = pending;
    pending = kind === PUNCTUATION && previous === DIGIT;
    if (wasPending ? kind !== DIGIT : kind >= PUNCTUATION && !pending) {
      const end = wasPending ? at - 1 : at;
      if (end > start) {
        words.push(start, end);
        wordSize += end - start;
      }
      start = kind === PUNCTUATION ? at + 1 : at;
    }
    if (kind !== SPACE) codes.push(code);
    previous = kind;
  }
  const numbers = checkNumbers ? numbersIn(text) : [];
  return { text, codes, words, wordSize, numbers };
}

/** Whether the text is one word and nothing else. */
const isWord = ({ codes, words, wordSize }: Prepared) =>
  words.length === 2 && wordSize === codes.length;

/** Returns the score, or `-1` as soon as it is certain to be below `limit`. */
function compare(a: Prepared, b: Prepared, limit = 0): number {
  const longest = Math.max(a.codes.length, b.codes.length);
  if (longest === 0) return 1;
  if (numbersConflict(a.numbers, b.numbers)) return 0;

  const useWords =
    a.wordSize > 0 && b.wordSize > 0 && !(isWord(a) && isWord(b));
  // Characters that are not shared cannot match, whatever their order, so the
  // shared count gives a cheap upper bound for both scores.
  const wordFactor = useWords
    ? (REORDER_FACTOR * 2) / (a.wordSize + b.wordSize)
    : 0;
  const factor = Math.max(1 / longest, wordFactor);

  // The shorter text limits how many can be shared, which needs no counting.
  const shortest = Math.min(a.codes.length, b.codes.length);
  if (shortest * factor + EPSILON < limit) return -1;

  let highestWordScore = 0;
  if (useWords || limit > 0) {
    const shared = countShared(a.codes, b.codes);
    if (shared * factor + EPSILON < limit) return -1;
    if (useWords) highestWordScore = shared * wordFactor + EPSILON;
  }

  const whole =
    1 -
    editDistance(a.codes, 0, a.codes.length, b.codes, 0, b.codes.length) /
      longest;
  if (whole >= REORDER_FACTOR || whole >= highestWordScore) return whole;
  // The word score cannot reach the limit, so it cannot change the outcome.
  if (highestWordScore < limit) return whole >= limit ? whole : -1;

  // A fixed order keeps the result symmetric when word pairs tie.
  const words = a.text <= b.text ? wordScore(a, b) : wordScore(b, a);
  return Math.max(whole, REORDER_FACTOR * words);
}

/**
 * Measures how alike two texts are in spelling.
 *
 * Whitespace is ignored and letter case matters. The order of the arguments
 * does not affect the result.
 *
 * @returns A number from `0` (nothing alike) to `1` (same text).
 * @throws {RangeError} If a text is longer than `options.maxLength`.
 *
 * @example
 * ```ts
 * similarity("form", "from"); // 0.75
 * ```
 */
export function similarity(a: string, b: string, options?: Options): number {
  const prepared = prepare(a, options);
  return a === b ? 1 : compare(prepared, prepare(b, options));
}

/**
 * Prepares a list once, to search it many times. It gives the same results as
 * `rank` and `closest`, and is faster when there is more than one query.
 *
 * Later changes to `candidates` have no effect on the matcher.
 *
 * @throws {RangeError} If any text is longer than `options.maxLength`.
 *
 * @example
 * ```ts
 * const matcher = createMatcher(["apple", "maple", "grape"]);
 * matcher.closest("aple")?.text; // "apple"
 * ```
 */
export function createMatcher(
  candidates: readonly string[],
  options?: SearchOptions,
): Matcher {
  const minScore = options?.minScore ?? 0;
  const list = candidates.map((text) => ({
    text,
    prepared: prepare(text, options),
  }));
  return {
    rank(query) {
      const prepared = prepare(query, options);
      const matches: Match[] = [];
      list.forEach((candidate, index) => {
        const score = compare(prepared, candidate.prepared, minScore);
        if (score >= minScore) {
          matches.push({ text: candidate.text, score, index });
        }
      });
      return matches.sort((x, y) => y.score - x.score);
    },
    closest(query) {
      const prepared = prepare(query, options);
      let best: Match | undefined;
      list.forEach((candidate, index) => {
        const limit = best ? best.score : minScore;
        const score = compare(prepared, candidate.prepared, limit);
        if (best ? score > limit : score >= limit) {
          best = { text: candidate.text, score, index };
        }
      });
      return best;
    },
  };
}

/**
 * Scores every candidate against the query and sorts them, most alike first.
 * Candidates with equal scores keep their input order.
 *
 * With `options.minScore`, candidates that score lower are left out.
 *
 * @throws {RangeError} If any text is longer than `options.maxLength`.
 *
 * @example
 * ```ts
 * rank("form", ["farm", "from", "tree"])[0];
 * // { text: "farm", score: 0.75, index: 0 }
 * ```
 */
export function rank(
  query: string,
  candidates: readonly string[],
  options?: SearchOptions,
): Match[] {
  return createMatcher(candidates, options).rank(query);
}

/**
 * Finds the candidate most like the query, or `undefined` when there are no
 * candidates or none reaches `options.minScore`. The first one wins a tie.
 *
 * @throws {RangeError} If any text is longer than `options.maxLength`.
 *
 * @example
 * ```ts
 * closest("aple", ["apple", "maple", "grape"])?.text; // "apple"
 * ```
 */
export function closest(
  query: string,
  candidates: readonly string[],
  options?: SearchOptions,
): Match | undefined {
  return createMatcher(candidates, options).closest(query);
}
