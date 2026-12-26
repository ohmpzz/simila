import { describe, expect, it } from "vitest";
import { closest, createMatcher, rank, similarity } from "../src/index.js";

describe("similarity", () => {
  it.each([
    ["a swap", "form", "from", 3 / 4],
    ["a substitution", "cat", "cut", 2 / 3],
    ["an insertion", "aple", "apple", 4 / 5],
    ["no shared characters", "abc", "xyz", 0],
    ["one side empty", "", "abc", 0],
    ["letter case", "Hello", "hello", 4 / 5],
    ["a missing Thai tone mark", "บ้าน", "บาน", 3 / 4],
    ["an emoji as one character", "a😀", "a😁", 1 / 2],
  ])("scores %s", (_, a, b, expected) => {
    expect(similarity(a, b)).toBeCloseTo(expected, 10);
  });

  it.each([
    ["identical text", "same", "same"],
    ["empty text", "", ""],
    ["whitespace", "ice cream", " icecream\n"],
    ["NFC and NFD", "caf\u00e9", "cafe\u0301"],
    ["SARA AM spelled in two parts", "น\u0E49\u0E33", "น\u0E4D\u0E49\u0E32"],
    [
      "SARA AM with the tone mark first",
      "น\u0E49\u0E33",
      "น\u0E49\u0E4D\u0E32",
    ],
    ["SARA AM without a tone mark", "ท\u0E33", "ท\u0E4D\u0E32"],
    ["SARA AE typed as two SARA E", "\u0E41ม", "\u0E40\u0E40ม"],
    ["Thai with a zero width space", "สวัสดี\u200Bครับ", "สวัสดีครับ"],
  ])("treats %s as the same", (_, a, b) => {
    expect(similarity(a, b)).toBe(1);
  });

  it("scores reordered words high, but below the same order", () => {
    expect(similarity("hello world", "world hello")).toBeCloseTo(0.95, 10);
  });

  it("does not let one word match twice", () => {
    expect(similarity("go go go", "go")).toBeLessThan(0.6);
  });

  it("distinguishes texts with the same character pairs", () => {
    expect(similarity("aaba", "abaa")).toBeLessThan(1);
  });

  it("handles punctuation-only text", () => {
    expect(similarity("!!", "??")).toBe(0);
  });

  it.each([
    ["dates", "2026-01-02", "2026-02-01"],
    ["versions", "1.2.3", "3.2.1"],
    ["IP addresses", "192.168.1.10", "192.168.10.1"],
    ["decimals", "3.5 kg", "5.3 kg"],
    ["Thai digits", "๑.๒.๓", "๓.๒.๑"],
  ])("does not reorder the parts of %s", (_, a, b) => {
    expect(similarity(a, b)).toBeLessThan(0.9);
  });

  it("still reorders whole numbers with punctuation inside", () => {
    expect(similarity("v1.2.3 release", "release v1.2.3")).toBeCloseTo(0.95);
    expect(similarity("due 2026-01-02", "2026-01-02, due")).toBeCloseTo(0.95);
  });

  it("splits on punctuation that is not between digits", () => {
    expect(similarity("John Smith", "Smith,John")).toBeCloseTo(0.95, 10);
    expect(similarity("1, 2", "2, 1")).toBeCloseTo(0.95, 10);
  });

  it.each([
    ["one word", "hello", "hello!!!!!"],
    ["several words", "hello world", "hello world!!!!!!!!"],
    ["brackets", "foo", "(((foo)))"],
  ])("gives extra punctuation the same score for %s", (_, a, b) => {
    expect(similarity(a, b)).toBeCloseTo(0.95, 10);
  });

  it("does not gain from an unrelated extra word", () => {
    expect(similarity("hello", "hello!!!!! x")).toBeLessThan(
      similarity("hello", "hello!!!!!"),
    );
  });

  it("pairs words at the length ratio limit but not below it", () => {
    // "ab" and "abcd" score exactly 0.5, "ab" and "abcde" only 0.4.
    expect(similarity("ab zz", "zz abcd")).toBeCloseTo(0.95 * 0.7, 10);
    expect(similarity("ab zz", "zz abcde")).toBeCloseTo((0.95 * 4) / 11, 10);
  });

  it("matches reordered Thai once words are separated", () => {
    expect(similarity("กาแฟ\u200Bเย็น", "เย็น\u200Bกาแฟ")).toBeCloseTo(0.95, 10);

    const segmenter = new Intl.Segmenter("th", { granularity: "word" });
    const spaced = (text: string) =>
      Array.from(segmenter.segment(text), (part) => part.segment).join(" ");
    expect(similarity(spaced("กาแฟเย็น"), spaced("เย็นกาแฟ"))).toBeCloseTo(
      0.95,
      10,
    );
  });

  it("is symmetric, bounded, and 1 only for the same text", () => {
    let seed = 1;
    const next = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    const alphabets = [
      "abc  ",
      "ab12.-, !",
      "กม\u0E40\u0E41\u0E49\u0E4D\u0E32\u0E33\u200B ",
      "a😀é\u0301\n.",
    ].map((alphabet) => Array.from(alphabet));
    const visible = (text: string) =>
      text
        .normalize("NFC")
        .replace(/\u200B/g, " ")
        .replace(/\u0E4D(\u0E49?)\u0E32/g, "$1\u0E33")
        .replace(/\u0E40\u0E40/g, "\u0E41")
        .replace(/\s/g, "");

    for (let i = 0; i < 8000; i++) {
      const alphabet = alphabets[i % alphabets.length] as string[];
      const randomText = () =>
        Array.from(
          { length: next(12) },
          () => alphabet[next(alphabet.length)],
        ).join("");
      const a = randomText();
      const b = randomText();
      const score = similarity(a, b);
      expect(score).toBe(similarity(b, a));
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(1);
      expect(score === 1).toBe(visible(a) === visible(b));
    }
  });
});

describe("edit distance", () => {
  /** The textbook table, to check the bit-parallel version against. */
  function referenceDistance(a: string[], b: string[]): number {
    const d = a.map((_, i) => [i]);
    d.push([a.length]);
    const at = (i: number, j: number) => d[i]?.[j] as number;
    for (let i = 0; i <= a.length; i++) {
      for (let j = i === 0 ? 0 : 1; j <= b.length; j++) {
        const row = d[i] as number[];
        if (i === 0 || j === 0) {
          row[j] = i + j;
          continue;
        }
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        row[j] = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1);
        row[j] = Math.min(at(i, j), at(i - 1, j - 1) + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          row[j] = Math.min(at(i, j), at(i - 2, j - 2) + 1);
        }
      }
    }
    return at(a.length, b.length);
  }

  it("matches the textbook table across 32-character blocks", () => {
    let seed = 7;
    const next = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    const lengths = [1, 2, 31, 32, 33, 63, 64, 65, 100];
    // Single words, so that only the character score applies.
    const alphabet = Array.from("abก😀");
    for (let i = 0; i < 1000; i++) {
      const [a, b] = [0, 1].map(() =>
        Array.from(
          { length: lengths[next(lengths.length)] as number },
          () => alphabet[next(alphabet.length)] as string,
        ),
      ) as [string[], string[]];
      expect(similarity(a.join(""), b.join(""))).toBe(
        1 - referenceDistance(a, b) / Math.max(a.length, b.length),
      );
    }
  });
});

describe("minScore", () => {
  const candidates = ["dog", "cut", "tac cat", "cat", "cot", ""];

  it("gives the same result as filtering afterwards", () => {
    const all = rank("cat", candidates);
    for (const minScore of [0, 0.3, 2 / 3, 0.9, 1]) {
      const kept = all.filter((match) => match.score >= minScore);
      expect(rank("cat", candidates, { minScore })).toEqual(kept);
      expect(closest("cat", candidates, { minScore })).toEqual(kept[0]);
    }
  });

  it("never changes a result by stopping early", () => {
    let seed = 11;
    const next = (limit: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % limit;
    };
    const units = Array.from("ab c,1ก😀");
    const randomText = () =>
      Array.from(
        { length: next(next(4) ? 12 : 90) },
        () => units[next(units.length)],
      ).join("");
    for (let i = 0; i < 1500; i++) {
      const query = randomText();
      const list = Array.from({ length: 5 }, randomText);
      const minScore = next(10) / 10;
      const kept = list
        .map((text, index) => ({ text, score: similarity(query, text), index }))
        .filter((match) => match.score >= minScore)
        .sort((x, y) => y.score - x.score);
      expect(rank(query, list, { minScore })).toEqual(kept);
      expect(closest(query, list, { minScore })).toEqual(kept[0]);
    }
  });

  it.each([
    ["the same letters in another order", "form", "from"],
    ["a much shorter text", "a", "abcdefg"],
    ["reordered words", "John Smith", "Smith, John"],
    ["reordered words with one missing", "red green blue", "blue red"],
    ["identical words around punctuation", "a-b", "b a"],
  ])("keeps a score exactly at the limit: %s", (_, a, b) => {
    const score = similarity(a, b);
    const match = { text: b, score, index: 0 };
    expect(rank(a, [b], { minScore: score })).toEqual([match]);
    expect(closest(a, [b], { minScore: score })).toEqual(match);
    expect(rank(a, [b], { minScore: score + 1e-6 })).toEqual([]);
  });

  it("keeps reordered words that are far apart character by character", () => {
    const options = { minScore: 0.9 };
    expect(closest("John Smith", ["Smith, John"], options)?.index).toBe(0);
  });

  it("returns nothing when no candidate is good enough", () => {
    expect(rank("cat", ["dog"], { minScore: 0.5 })).toEqual([]);
    expect(closest("cat", ["dog"], { minScore: 0.5 })).toBeUndefined();
  });

  it("still rejects a candidate that is too long", () => {
    const list = ["cat", "x".repeat(1001)];
    expect(() => closest("cat", list, { minScore: 1 })).toThrow(RangeError);
  });
});

describe("rank", () => {
  it("sorts by score and keeps the original index", () => {
    expect(rank("cat", ["dog", "cat", "cut"])).toEqual([
      { text: "cat", score: 1, index: 1 },
      { text: "cut", score: expect.closeTo(2 / 3, 10), index: 2 },
      { text: "dog", score: 0, index: 0 },
    ]);
  });

  it("keeps input order on ties and leaves the input alone", () => {
    const candidates = ["xyz", "cut", "cot"];
    expect(rank("cat", candidates).map((m) => m.text)).toEqual([
      "cut",
      "cot",
      "xyz",
    ]);
    expect(candidates).toEqual(["xyz", "cut", "cot"]);
  });
});

describe("closest", () => {
  it("returns the best candidate", () => {
    expect(closest("aple", ["grape", "apple"])).toEqual({
      text: "apple",
      score: 0.8,
      index: 1,
    });
  });

  it("returns undefined without candidates", () => {
    expect(closest("a", [])).toBeUndefined();
  });
});

describe("maxLength", () => {
  const long = "a".repeat(1001);

  it("accepts 1000 characters by default and rejects more", () => {
    expect(similarity("a".repeat(1000), "a".repeat(1000))).toBe(1);
    expect(() => similarity(long, "a")).toThrow(RangeError);
    expect(() => similarity("a", long)).toThrow(
      "Text length 1001 exceeds maxLength 1000",
    );
  });

  it("covers the query and every candidate", () => {
    for (const find of [rank, closest]) {
      expect(() => find(long, ["a"])).toThrow(RangeError);
      expect(() => find("a", ["a", long])).toThrow(RangeError);
      expect(() => find("abc", ["a"], { maxLength: 2 })).toThrow(RangeError);
      expect(() => find(long, [long], { maxLength: 1001 })).not.toThrow();
    }
  });

  it("can be raised, lowered, or turned off", () => {
    expect(similarity(long, long, { maxLength: 1001 })).toBe(1);
    expect(similarity(long, long, { maxLength: Infinity })).toBe(1);
    expect(() => similarity("abc", "abc", { maxLength: 2 })).toThrow(
      RangeError,
    );
  });

  it("keeps the default for undefined and rejects NaN", () => {
    expect(() => similarity(long, "a", { maxLength: undefined })).toThrow(
      RangeError,
    );
    expect(() => similarity("a", "a", { maxLength: Number.NaN })).toThrow(
      RangeError,
    );
  });

  it("handles the most word pairs the default allows", () => {
    expect(similarity("a b ".repeat(250), "a c ".repeat(250))).toBeCloseTo(
      0.5,
      10,
    );
  });
});

describe("clean", () => {
  const clean = (name: string) =>
    name.toLowerCase().replace(/บริษัท|บจก\.|จำกัด/g, "");

  it("compares the cleaned texts", () => {
    expect(similarity("John Smith", "JOHN SMITH", { clean })).toBe(1);
    expect(similarity("บริษัท เอบีซี จำกัด", "บจก. เอบีซี", { clean })).toBe(1);
  });

  it("receives Thai vowels in their usual encoding", () => {
    const decomposed = "เอบีซี จ\u0E4D\u0E32กัด";
    expect(similarity(decomposed, "เอบีซี", { clean })).toBe(1);
  });

  it("normalizes what clean returns", () => {
    const decompose = (text: string) => text.normalize("NFD");
    expect(similarity("café", "cafe", { clean: decompose })).toBe(0.75);
  });

  it("does not treat two emptied names as the same", () => {
    const options = { clean };
    const score = similarity("บริษัท จำกัด", "บจก.", options);
    expect(score).toBe(similarity("บริษัท จำกัด", "บจก."));
    expect(score).toBeLessThan(0.5);
    expect(similarity("บจก.", "บริษัท จำกัด", options)).toBe(score);
  });

  it("returns the original text and index", () => {
    const list = ["บริษัท สยาม จำกัด", "บริษัท ABC จำกัด"];
    const options = { clean, minScore: 0.9 };
    const expected = { text: "บริษัท ABC จำกัด", score: 1, index: 1 };
    expect(closest("abc", list, options)).toEqual(expected);
    expect(rank("abc", list, options)).toEqual([expected]);
  });

  it("limits the length before and after cleaning", () => {
    let calls = 0;
    const shorten = () => {
      calls++;
      return "a";
    };
    expect(() =>
      similarity("abc", "a", { maxLength: 2, clean: shorten }),
    ).toThrow(RangeError);
    expect(calls).toBe(0);
    const lengthen = (text: string) => text.repeat(3);
    expect(() =>
      similarity("a", "b", { maxLength: 2, clean: lengthen }),
    ).toThrow(RangeError);
  });
});

describe("checkNumbers", () => {
  const options = { checkNumbers: true };

  it.each([
    ["models", "iPhone 15 Pro 256GB", "iPhone 14 Pro 256GB"],
    ["codes", "INV-10023", "INV-10032"],
    ["decimals", "Water 1.5 L", "Water 5 L"],
    ["Thai digits", "น้ำดื่ม ๖๐๐ มล.", "น้ำดื่ม ๕๐๐ มล."],
    ["long codes", "90071992547409921", "90071992547409922"],
  ])("scores different %s 0", (_, a, b) => {
    expect(similarity(a, b)).toBeGreaterThan(0.5);
    expect(similarity(a, b, options)).toBe(0);
    expect(similarity(b, a, options)).toBe(0);
  });

  it.each([
    ["no numbers", "form", "from"],
    ["a number on one side only", "iPhone 15 Pro", "iPhone 15 Pro 256GB"],
    ["reordered numbers", "Cable 2 m 5 A", "5 A cable 2 m"],
    ["a thousands separator", "Paper 1,500 sheets", "Paper 1500 sheets"],
    ["extra zeros", "Pipe 1.50 m No. 007", "Pipe 1.5 m No. 7"],
    ["Thai and Arabic digits", "น้ำดื่ม ๖๐๐ มล.", "น้ำดื่ม 600 มล."],
  ])("does not change the score for %s", (_, a, b) => {
    expect(similarity(a, b)).toBeGreaterThan(0);
    expect(similarity(a, b, options)).toBe(similarity(a, b));
  });

  it("skips a closer spelling with the wrong number", () => {
    const list = ["iPhone 14 Pro 256GB", "Apple iPhone 15 Pro 256 GB"];
    expect(closest("iPhone 15 Pro 256GB", list)?.index).toBe(0);
    expect(closest("iPhone 15 Pro 256GB", list, options)?.index).toBe(1);
    expect(
      rank("iPhone 15 Pro 256GB", list, { ...options, minScore: 0.1 }),
    ).toHaveLength(1);
  });

  it("looks at the cleaned text", () => {
    const clean = (text: string) => text.replace(/\(.*\)/, "");
    const [a, b] = ["Pen (lot 12)", "Pen (lot 99)"];
    expect(similarity(a, b, options)).toBe(0);
    expect(similarity(a, b, { ...options, clean })).toBe(1);
  });
});

describe("createMatcher", () => {
  const list = ["บริษัท สยาม 12 จำกัด", "Smith, John", "สยาม 12", "สยาม 14"];

  it("gives the same results as rank and closest for every query", () => {
    const options = {
      clean: (text: string) => text.replace(/บริษัท|จำกัด/g, ""),
      checkNumbers: true,
      minScore: 0.5,
    };
    const matcher = createMatcher(list, options);
    for (const query of ["สยาม 12", "John Smith", "สยาม 14", "xyz", ""]) {
      expect(matcher.rank(query)).toEqual(rank(query, list, options));
      expect(matcher.closest(query)).toEqual(closest(query, list, options));
    }
  });

  it("cleans each candidate once", () => {
    const cleaned: string[] = [];
    const clean = (text: string) => {
      cleaned.push(text);
      return text;
    };
    const matcher = createMatcher(["a", "b"], { clean });
    matcher.closest("c");
    matcher.rank("d");
    expect(cleaned).toEqual(["a", "b", "c", "d"]);
  });

  it("is not affected by later changes to the list", () => {
    const names = ["cat"];
    const matcher = createMatcher(names);
    names[0] = "dog";
    names.push("cut");
    expect(matcher.rank("cat")).toEqual([{ text: "cat", score: 1, index: 0 }]);
  });

  it("limits the length of candidates and queries", () => {
    expect(() => createMatcher(["abc"], { maxLength: 2 })).toThrow(RangeError);
    const matcher = createMatcher(["ab"], { maxLength: 2 });
    expect(() => matcher.closest("abc")).toThrow(RangeError);
    expect(() => matcher.rank("abc")).toThrow(RangeError);
  });
});

describe("browser global", () => {
  it("exposes the public functions", async () => {
    await import("../src/global.js");
    expect(globalThis).toHaveProperty("simila", {
      closest,
      createMatcher,
      rank,
      similarity,
    });
  });
});
