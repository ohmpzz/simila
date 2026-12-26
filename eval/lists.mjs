// Matches two generated lists and counts right, wrong, and missed matches.
// Run `pnpm run build` first, then `node eval/lists.mjs [--examples]`.
//
// Each group has a database of 500 names and a second list of 500. In the second
// list, 350 names are altered copies from the database and 150 are not in it.
// The counts add up five such pairs of lists.
// The names are made up and the errors are random, so the counts are good for
// comparing options and versions. They do not predict results on real records.
import { createMatcher } from "../dist/index.js";
import { clean } from "./clean.mjs";

const SIZE = 500;
const PRESENT = 350;

const ROUNDS = 5;
/** How far the best match must lead the second one to be clear. */
const LEAD = 0.05;

let seed = 1;
const next = (limit) => {
  seed = (seed * 48271) % 2147483647;
  return seed % limit;
};
const pick = (list) => list[next(list.length)];
const words = (text) => text.trim().split(/\s+/);

const FIRST_TH = words(
  "สมชาย สมหญิง สมศักดิ์ สมพร สุดา สุชาติ สุรชัย ประเสริฐ ประยุทธ์ วิชัย วิไล วันชัย ณัฐพล ณัฐวุฒิ ณัฐธิดา กิตติ กิตติพงษ์ ธนพล ธนากร พรทิพย์ พรชัย มาลี มานะ อรุณ อารีย์ ชลธิชา ปิยะ ศิริพร จันทร์เพ็ญ น้ำฝน",
);
const LAST_TH = words(
  "ใจดี ใจงาม ศรีสุข ศรีสุวรรณ แสงทอง แสงจันทร์ ทองดี ทองคำ บุญมา บุญมี บุญเรือง วงศ์สวัสดิ์ วงศ์ใหญ่ พันธุ์ดี เจริญสุข เจริญผล รักไทย รักษา สุขใจ สุขสันต์ มั่นคง มั่งมี แก้วมณี แก้วใส อินทร์แก้ว คำแพง น้ำเงิน ชัยชนะ",
);
const FIRST_EN = words(
  "John Jane Joan Jon Michael Michelle David Daniel Daniela Maria Marie Mario Sarah Sara Robert Roberta Thomas Katherine Andrew Andrea Peter Petra Steven Stephanie",
);
const LAST_EN = words(
  "Smith Smythe Johnson Johnston Williams Williamson Brown Browning Lee Leigh Garcia Garza Martin Martinez Anderson Andrews Clark Clarke Lewis Harris Harrison Walker",
);
const NAME_TH = words(
  "สยาม ไทย เอเชีย รุ่งเรือง รุ่งโรจน์ เจริญ มั่งคั่ง ทองดี ธนา กรุงเทพ ล้านนา อันดามัน น้ำใส บูรพา ศรีไทย พัฒนา",
);
const TRADE_TH = words(
  "การค้า พาณิชย์ ขนส่ง ก่อสร้าง อาหาร เคมี การพิมพ์ พลาสติก ยานยนต์ เกษตร คอนกรีต ประกันภัย",
);
const NAME_EN = words(
  "Pacific Atlantic Northern Southern Golden Silver Blue Green Delta Sigma Summit Harbor Pioneer Premier Global National",
);
const TRADE_EN = words(
  "Foods Trading Logistics Construction Chemicals Printing Plastics Motors Farms Insurance Textiles Electronics",
);
const PRODUCTS = [
  () =>
    `${pick(["iPhone", "Galaxy", "Pixel", "Redmi", "Xperia"])} ${next(8) + 10} ${pick(["Pro", "Plus", "Lite"])} ${pick([64, 128, 256, 512])}GB`,
  () =>
    `${pick(["Wireless", "Gaming", "Compact"])} ${pick(["Mouse", "Keyboard", "Headset", "Speaker", "Webcam"])} ${pick(["Black", "White", "Red", "Blue", "Green", "Pink"])}`,
  () =>
    `${pick(["USB-C", "HDMI", "Ethernet"])} Cable ${pick(["0.5", "1", "1.5", "2", "3", "5", "10", "15"])}m ${pick(["Black", "White"])}`,
  () =>
    `${pick(["น้ำดื่ม", "นมสด", "น้ำส้ม", "ชาเขียว", "กาแฟ", "โซดา"])} ${pick([250, 330, 500, 600, 1500])} มล. แพ็ค ${pick([6, 12, 24])}`,
  () =>
    `${pick(["เสื้อยืด", "เสื้อโปโล", "กางเกงขาสั้น"])} ${pick(["สีดำ", "สีแดง", "สีขาว", "สีน้ำเงิน", "สีเขียว", "สีเทา"])} ${pick(["S", "M", "L", "XL", "XXL"])}`,
];

const changeAt = (text, edit) => {
  const chars = Array.from(text);
  // Digits stay as they are: a changed digit is a different product.
  const spots = chars.flatMap((char, i) =>
    /[\p{L}\p{M}]/u.test(char) ? i : [],
  );
  edit(chars, pick(spots), chars[pick(spots)]);
  return chars.join("");
};

/** Errors that can happen to any name. Each returns the altered name. */
const typos = [
  (t) => changeAt(t, (chars, i) => chars.splice(i, 1)),
  (t) => changeAt(t, (chars, i) => chars.splice(i, 0, chars[i])),
  (t) =>
    changeAt(t, (chars, i, other) => {
      chars[i] = other;
    }),
  (t) =>
    changeAt(t, (chars, i) => {
      if (/\p{L}|\p{M}/u.test(chars[i + 1] ?? "")) {
        [chars[i], chars[i + 1]] = [chars[i + 1], chars[i]];
      }
    }),
];
const styles = [
  (t) => t.toUpperCase(),
  (t) => t.toLowerCase(),
  (t) => t.replace(" ", ""),
  (t) => t.replaceAll(" ", "  "),
  (t) =>
    t.replaceAll("\u0E33", "\u0E4D\u0E32").replaceAll("\u0E41", "\u0E40\u0E40"),
  (t) => t.replace(/[\u0E48-\u0E4C]/, ""),
];
const swapWords = (t) => {
  const [first, ...rest] = t.split(" ");
  return `${rest.join(" ")}${pick([" ", ", "])}${first}`;
};

// `make` returns the parts of a name. `write` turns them into text the way one
// source would, so the two lists can use different titles and company forms.
const groups = {
  people: {
    make: () =>
      next(2)
        ? { th: true, core: `${pick(FIRST_TH)} ${pick(LAST_TH)}` }
        : { th: false, core: `${pick(FIRST_EN)} ${pick(LAST_EN)}` },
    write: ({ th, core }) =>
      // "ดร." and "Dr." are not in `clean`, as real lists hold surprises too.
      pick(
        th ? ["", "", "นาย", "คุณ", "ดร."] : ["", "", "Mr. ", "Ms. ", "Dr. "],
      ) + core,
    errors: [swapWords],
  },
  companies: {
    make: () =>
      next(2)
        ? { th: true, core: pick(NAME_TH) + pick(NAME_TH) + pick(TRADE_TH) }
        : {
            th: false,
            core: `${pick(NAME_EN)} ${pick(NAME_EN)} ${pick(TRADE_EN)}`,
          },
    write: ({ th, core }) =>
      // "บ." and "PLC" are not in `clean`.
      pick(
        th
          ? [
              `บริษัท ${core} จำกัด`,
              `บจก. ${core}`,
              `บจก.${core}`,
              core,
              `บ. ${core}`,
            ]
          : [
              `${core} Co., Ltd.`,
              `${core} Company Limited`,
              `${core} Inc.`,
              core,
              `${core} PLC`,
            ],
      ),
    errors: [],
  },
  products: {
    make: () => ({ core: pick(PRODUCTS)() }),
    write: ({ core }) => core,
    errors: [
      swapWords,
      (t) => t.replace(/(\d)(GB|m\b)/, "$1 $2"),
      (t) =>
        t.replace(/[0-9]/g, (d) =>
          /[ก-ฮ]/.test(t) ? String.fromCharCode(0x0e50 + Number(d)) : d,
        ),
      (t) => `${t} ${pick(["(new)", "ของแท้", "- sale"])}`,
    ],
  },
};

function makeLists({ make, write, errors }) {
  const seen = new Map();
  for (let tries = 0; seen.size < SIZE * 2 - PRESENT && tries < 1e5; tries++) {
    const name = make();
    seen.set(name.core, name);
  }
  if (seen.size < SIZE * 2 - PRESENT) throw new Error("Not enough names");
  const names = [...seen.values()];
  const database = names.slice(0, SIZE);
  const queries = [...database.slice(0, PRESENT), ...names.slice(SIZE)].map(
    (name, i) => {
      let text = write(name);
      for (let n = next(3); n > 0; n--) {
        text = pick([typos, styles, errors.length ? errors : styles].flat())(
          text,
        );
      }
      return { text, expected: i < PRESENT ? i : -1 };
    },
  );
  return { database: database.map(write), queries };
}

for (const [group, source] of Object.entries(groups)) {
  const rounds = Array.from({ length: ROUNDS }, () => makeLists(source));
  const present = PRESENT * ROUNDS;
  console.log(
    `\n${group}: ${present} to find, ${(SIZE - PRESENT) * ROUNDS} not in the database`,
  );
  for (const [title, options] of [
    ["as given", {}],
    ["clean", { clean }],
    ["clean + checkNumbers", { clean, checkNumbers: true }],
  ]) {
    if (options.checkNumbers && group !== "products") continue;
    const found = rounds.flatMap(({ database, queries }) => {
      const matcher = createMatcher(database, options);
      return queries.map(({ text, expected }) => {
        const [match, second] = matcher.rank(text);
        return {
          text,
          match,
          right: match.index === expected,
          answer: database[expected] ?? "none",
          clear: match.score - second.score >= LEAD,
        };
      });
    });
    for (const minScore of [0.7, 0.8, 0.85, 0.9]) {
      const kept = found.filter(({ match }) => match.score >= minScore);
      const count = (list) => {
        const right = list.filter((item) => item.right).length;
        const wrong = list.length - right;
        return `${String(right).padStart(4)} right ${String(wrong).padStart(3)} wrong`;
      };
      console.log(
        `  ${title.padEnd(21)} minScore ${minScore.toFixed(2)}: ${count(kept)} | clear lead only: ${count(kept.filter((item) => item.clear))}`,
      );
    }
    if (process.argv.includes("--examples")) {
      const wrong = found.filter((f) => !f.right && f.match.score >= 0.8);
      for (const { text, match, answer, clear } of wrong.slice(0, 20)) {
        console.log(
          `    ${match.score.toFixed(2)} ${clear ? "clear" : "close"} ${text} => ${match.text}; should be ${answer}`,
        );
      }
    }
  }
}
