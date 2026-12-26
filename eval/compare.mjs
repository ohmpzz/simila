// Compares ranking quality of simila with simpler measures.
// Run `pnpm run build` first, then `node eval/compare.mjs`.
import { similarity } from "../dist/index.js";

// [query, text that should win, text that should lose]
const cases = {
  en: [
    ["form", "from", "fork lift"],
    ["teh", "the", "ten"],
    ["recieve", "receive", "relieve"],
    ["ab", "ba", "xy"],
    ["cat", "cut", "dog"],
    ["aaba", "aaba", "abaa"],
    ["definately", "definitely", "defiantly"],
    ["adress", "address", "actress"],
    ["hello world", "world hello", "hello word game"],
    ["ice cream", "icecream", "ice cube"],
    ["John Smith", "Smith, John", "John Smythe-Jones"],
    ["jon smith", "john smith", "joan smithers"],
    ["web applications", "applications of the web", "web publications"],
    ["samsung galaxy s21", "galaxy s21 samsung", "samsung galaxy tab a8"],
    ["wireless mouse", "mouse wireles", "wireless router"],
    ["seperate", "separate", "desperate"],
    ["calendar", "calender", "colander"],
    ["night light", "nihgt light", "right fight"],
    ["caf\u00e9", "cafe\u0301", "cage"],
    ["new york city", "new yrok city", "new work city hall"],
  ],
  th: [
    ["น้ำ", "นำ", "ตา"],
    ["น้ำ", "น\u0E4D\u0E49า", "น้า"],
    ["แม่", "เเม่", "แม้"],
    ["บ้าน", "บาน", "ร้าน"],
    ["ข้าว", "ขาว", "ข่าวสาร"],
    ["ข้าวผัด", "ข้าวผดั", "ข้าวมัน"],
    ["กรุงเทพ", "กรุงเทฟ", "กรุงไทย"],
    ["สวัสดี", "สวัดดี", "สวัสดิการ"],
    ["อนุญาต", "อนุญาติ", "อนุบาล"],
    ["สังเกต", "สังเกตุ", "สังคม"],
    ["กะเพรา", "กระเพรา", "กะเพาะ"],
    ["โทรศัพท์", "โทรสัพ", "โทรทัศน์"],
    ["คอมพิวเตอร์", "คอมพิวเตอ", "คอมเพรสเซอร์"],
    ["สมชาย ใจดี", "ใจดี สมชาย", "สมชาย ใจร้าย"],
    ["กาแฟ เย็น", "กาแฟเย็น", "กาแฟร้อน"],
    ["มา", "ม้า", "ไป"],
  ],
};

function dice(a, b) {
  const grams = (s) => {
    const t = s.replace(/\s+/g, "");
    return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) =>
      t.slice(i, i + 2),
    );
  };
  if (a.replace(/\s+/g, "") === b.replace(/\s+/g, "")) return 1;
  const left = grams(a);
  const rest = grams(b);
  const total = left.length + rest.length;
  let shared = 0;
  for (const gram of left) {
    const at = rest.indexOf(gram);
    if (at < 0) continue;
    rest.splice(at, 1);
    shared++;
  }
  return total === 0 ? 0 : (2 * shared) / total;
}

function lcsRatio(a, b) {
  const [x, y] = [a, b].map((s) => [...s.normalize("NFC").replace(/\s+/g, "")]);
  let row = new Array(y.length + 1).fill(0);
  for (const char of x) {
    const next = [0];
    y.forEach((other, j) => {
      next.push(char === other ? row[j] + 1 : Math.max(row[j + 1], next[j]));
    });
    row = next;
  }
  return (2 * row[y.length]) / (x.length + y.length);
}

for (const [language, triples] of Object.entries(cases)) {
  for (const [name, score] of Object.entries({ dice, lcsRatio, similarity })) {
    let gap = 0;
    const wrong = [];
    for (const [query, good, bad] of triples) {
      const difference = score(query, good) - score(query, bad);
      gap += difference;
      if (difference <= 0) wrong.push(query);
    }
    console.log(
      `${language} ${name}: ${triples.length - wrong.length}/${triples.length} correct, mean gap ${(gap / triples.length).toFixed(3)}; missed: ${wrong.join(" | ") || "none"}`,
    );
  }
}

for (const length of [10, 100, 1000]) {
  const a = "abcdefghi ".repeat(length / 10);
  const b = "abdcefghx ".repeat(length / 10);
  const runs = Math.ceil(20000 / length);
  const start = performance.now();
  for (let i = 0; i < runs; i++) similarity(a, b);
  console.log(
    `${length} chars: ${((performance.now() - start) / runs).toFixed(3)} ms per call`,
  );
}
