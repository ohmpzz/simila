// Compares simila with other string similarity packages.
// Every contender is first checked on whether it ranks the right text higher,
// because a fast wrong answer is not useful. See "Benchmarks" in the README.
import damerau from "damerau-levenshtein";
import * as fastest from "fastest-levenshtein";
import stringSimilarity from "string-similarity";
import { Bench } from "tinybench";
import * as simila from "../dist/index.js";

const damerauScore = (a, b) => damerau(a, b).similarity;

/** Each contender returns a score from 0 to 1. */
const scorers = {
  simila: simila.similarity,
  "fastest-levenshtein": (a, b) =>
    1 - fastest.distance(a, b) / Math.max(a.length, b.length),
  "damerau-levenshtein": damerauScore,
  "string-similarity": stringSimilarity.compareTwoStrings,
};

/** Each contender returns the best candidate, using its own search if it has one. */
const finders = {
  simila: (query, list) => simila.closest(query, list).text,
  "fastest-levenshtein": fastest.closest,
  "damerau-levenshtein": (query, list) => {
    let best = list[0];
    let bestScore = -1;
    for (const text of list) {
      const score = damerauScore(query, text);
      if (score > bestScore) {
        best = text;
        bestScore = score;
      }
    }
    return best;
  },
  "string-similarity": (query, list) =>
    stringSimilarity.findBestMatch(query, list).bestMatch.target,
};

const WORDS =
  "the quick brown fox jumps over a lazy dog while seven small birds watch from an old stone wall near the river and nobody in town seems to notice".split(
    " ",
  );

const OTHER_WORDS =
  "every morning our baker opens his shop before dawn then kneads fresh dough by hand until warm loaves fill each shelf with golden crust".split(
    " ",
  );

/** Repeats a word list, starting at `offset`, up to `length` characters. */
function prose(words, length, offset) {
  let text = "";
  for (let i = offset; text.length < length; i++) {
    text += `${words[(i * 7) % words.length]} `;
  }
  return text.slice(0, length);
}

/** Replaces one character out of every `interval`. */
const withTypos = (text, interval) =>
  Array.from(text, (char, i) => (i % interval === 5 ? "#" : char)).join("");

// [query, text that should win, text that should lose]
const categories = {
  "Short words with typos": [
    ["recieve", "receive", "relieve"],
    ["definately", "definitely", "defiantly"],
    ["calendar", "calender", "colander"],
    ["teh", "the", "ten"],
    ["seperate", "separate", "desperate"],
  ],
  "Reordered words": [
    ["John Smith", "Smith, John", "John Smythe-Jones"],
    ["samsung galaxy s21", "galaxy s21 samsung", "samsung galaxy tab a8"],
    ["wireless mouse", "mouse wireless", "wireless router"],
    ["hello world", "world hello", "hello word game"],
  ],
  Thai: [
    // The first two pairs look the same on screen but are encoded differently.
    ["น้ำ", "น\u0E4D\u0E49า", "น้า"],
    ["แม่", "เเม่", "แม้"],
    ["กรุงเทพ", "กรุงเทฟ", "กรุงไทย"],
    ["กะเพรา", "กระเพรา", "กะเพาะ"],
    ["โทรศัพท์", "โทรสัพ", "โทรทัศน์"],
  ],
  "100 characters": [0, 3, 8].map((offset) => {
    const text = prose(WORDS, 100, offset);
    return [text, withTypos(text, 20), prose(OTHER_WORDS, 100, offset)];
  }),
  "100 characters, reordered": [0, 3, 8].map((offset) => {
    const text = prose(WORDS, 100, offset);
    const reversed = text.trim().split(" ").reverse().join(" ");
    return [text, reversed, prose(OTHER_WORDS, 100, offset)];
  }),
  "1,000 characters": [0, 3, 8].map((offset) => {
    const text = prose(WORDS, 1000, offset);
    return [text, withTypos(text, 20), prose(OTHER_WORDS, 1000, offset)];
  }),
};

const FIRST = "Alice Brian Carla David Elena Frank Grace Henry Irene James";
const MIDDLE = "Ann Bay Cole Dale Eve Finn Gray Hope Ivy Jude";
const LAST =
  "Anderson Bennett Crawford Donovan Ellison Fletcher Gardner Hughes Ingram Jackson";
const names = FIRST.split(" ").flatMap((first) =>
  MIDDLE.split(" ").flatMap((middle) =>
    LAST.split(" ").map((last) => `${first} ${middle} ${last}`),
  ),
);
// [query, candidate that should win]
const searches = [
  ["Alcie Ann Anderson", "Alice Ann Anderson"],
  ["Elena Finn Fletchr", "Elena Finn Fletcher"],
  ["James Jude Jacksen", "James Jude Jackson"],
  ["Henry Hope Huhges", "Henry Hope Hughes"],
];

// Runs only the groups whose title contains this text, such as "names".
const filter = process.argv[2] ?? "";

let sink = 0;

/**
 * Checks and times one category. `run` does one unit of work for a case and
 * returns a number, which is kept so that the engine cannot skip the work.
 */
async function measure(title, cases, contenders, { isCorrect, run }) {
  if (!title.includes(filter)) return;
  const bench = new Bench({ time: 1000, warmupTime: 250 });
  for (const [name, contender] of Object.entries(contenders)) {
    bench.add(name, () => {
      for (const item of cases) sink += run(contender, item);
    });
  }
  await bench.run();

  console.log(`\n${title}`);
  for (const { name, result } of bench.tasks) {
    if (result.state !== "completed") {
      throw result.error ?? new Error(`${name}: ${result.state}`);
    }
    const right = cases.filter((item) => isCorrect(contenders[name], item));
    const mark = right.length === cases.length ? "✔" : "✘";
    const opsPerSecond = Math.round(
      (1000 / result.latency.mean) * cases.length,
    ).toLocaleString("en-US");
    console.log(
      `  ${mark} ${name.padEnd(20)} ${right.length}/${cases.length} correct ${opsPerSecond.padStart(12)} ops/sec ±${result.latency.rme.toFixed(2)}%`,
    );
  }
}

console.log(`Node.js ${process.version}`);

for (const [title, cases] of Object.entries(categories)) {
  await measure(title, cases, scorers, {
    isCorrect: (score, [query, good, bad]) =>
      score(query, good) > score(query, bad),
    run: (score, [query, good]) => score(query, good),
  });
}

await measure("Best match among 1,000 names", searches, finders, {
  isCorrect: (find, [query, expected]) => find(query, names) === expected,
  run: (find, [query]) => find(query, names).length,
});

if (!Number.isFinite(sink)) throw new Error("A contender returned no number");
