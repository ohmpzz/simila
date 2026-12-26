// Counts wrong and missed matches at several values of `minScore`.
// Run `pnpm run build` first, then `node eval/names.mjs`.
//
// The pairs are written by hand to look like common data problems. They are not
// a sample of real records, so do not read the counts as general accuracy.
import { similarity } from "../dist/index.js";
import { clean } from "./clean.mjs";

// [name in one source, name in the other, whether they are the same thing]
const groups = {
  people: [
    ["John Smith", "JOHN SMITH", true],
    ["John Smith", "Smith, John", true],
    ["John Smith", "Jon Smith", true],
    ["Katherine Jones", "Katharine Jones", true],
    ["Mr. David Lee", "David Lee", true],
    ["Maria Garcia Lopez", "Garcia Lopez, Maria", true],
    ["นายสมชาย ใจดี", "สมชาย ใจดี", true],
    ["นางสาวสุดา แสงทอง", "น.ส.สุดา แสงทอง", true],
    ["ใจดี สมชาย", "สมชาย ใจดี", true],
    ["ณัฐวุฒิ ศรีสุข", "ณัฐวุฒ ศรีสุข", true],
    ["John Smith", "Jane Smith", false],
    ["John Smith", "John Smythe-Jones", false],
    ["David Lee", "Daniel Lee", false],
    ["Maria Garcia", "Mario Garza", false],
    ["สมชาย ใจดี", "สมหญิง ใจดี", false],
    ["นายสมชาย ใจดี", "นายสมศักดิ์ ใจงาม", false],
    ["นางสาวสุดา แสงทอง", "นางสาวมาลี แสงจันทร์", false],
    ["ณัฐวุฒิ ศรีสุข", "ณัฐพล ศรีสุข", false],
  ],
  companies: [
    ["บริษัท เอบีซี จำกัด", "เอบีซี", true],
    ["บริษัท เอบีซี จำกัด", "บจก. เอบีซี", true],
    ["บริษัท สยามการค้า จำกัด (มหาชน)", "บมจ. สยามการค้า", true],
    ["หจก. รุ่งเรืองพาณิชย์", "ห้างหุ้นส่วนจำกัด รุ่งเรืองพานิชย์", true],
    ["บริษัท น้ำใส จำกัด", "บริษัท น\u0E4D\u0E49\u0E32ใส จ\u0E4D\u0E32กัด", true],
    ["Acme Co., Ltd.", "ACME Company Limited", true],
    ["Northwind Traders Inc.", "Northwind Trader", true],
    ["Blue Sky Foods Ltd", "BlueSky Foods", true],
    ["บริษัท เอบีซี จำกัด", "บริษัท สยาม จำกัด", false],
    ["บริษัท เอบีซี จำกัด", "บริษัท เอบีดี จำกัด", false],
    ["บริษัท รุ่งเรือง จำกัด", "บริษัท รุ่งโรจน์ จำกัด", false],
    ["บริษัท ทองดี จำกัด", "บริษัท มั่งมี จำกัด", false],
    ["Acme Co., Ltd.", "Apex Co., Ltd.", false],
    ["Pacific Foods Company Limited", "Atlantic Foods Company Limited", false],
    ["Delta Corporation", "Sigma Corporation", false],
    ["Blue Sky Foods Ltd", "Blue Sea Foods Ltd", false],
  ],
  products: [
    ["iPhone 15 Pro 256GB", "Apple iPhone 15 Pro 256 GB", true],
    ["Samsung Galaxy S21", "galaxy s21 samsung", true],
    ["Coca-Cola 325ml", "Coca Cola 325 ml", true],
    ["Wireless Mouse Black", "Mouse, wireless, black", true],
    ["กะเพราไก่", "กระเพราไก่", true],
    ["น้ำดื่ม ๖๐๐ มล.", "น้ำดื่ม 600 มล.", true],
    ["เสื้อยืด สีดำ XL", "เสื้อยืดสีดำ xl", true],
    ["iPhone 15 Pro 256GB", "iPhone 14 Pro 256GB", false],
    ["iPhone 15 Pro 256GB", "iPhone 15 Pro 128GB", false],
    ["Coca-Cola 325ml", "Coca-Cola 500ml", false],
    ["Samsung Galaxy S21", "Samsung Galaxy S22", false],
    ["น้ำดื่ม 600 มล.", "น้ำดื่ม 1500 มล.", false],
    ["Wireless Mouse Black", "Wireless Keyboard Black", false],
    ["เสื้อยืด สีดำ XL", "เสื้อยืด สีแดง XL", false],
  ],
  // Written after `clean` above, to include cases that numbers make harder.
  "more products": [
    ["Sony WH-1000XM5 Headphones", "Sony WH1000XM5 headphones", true],
    ["Logitech MX Master 3S", "Logitech MX Master 3S 2024", true],
    [
      "Copy paper A4 80 gsm 500 sheets",
      "Copy Paper A4 80gsm (500 sheets)",
      true,
    ],
    ["USB-C cable 1.5m", "USB C Cable 1.50 m", true],
    ["Drinking water 1.5 L", "Drinking water 1500 ml", true],
    ["ปูนซีเมนต์ 50 กก.", "ปูนซิเมนต์ 50 กก", true],
    ["นมสด 2 ลิตร แพ็ค 6", "นมสด 2 ลิตร แพค 6", true],
    ["Sony WH-1000XM5 Headphones", "Sony WH-1000XM4 Headphones", false],
    ["Logitech MX Master 3S", "Logitech MX Master 2S", false],
    ["USB-C cable 1.5m", "USB-C cable 2m", false],
    ["ปูนซีเมนต์ 50 กก.", "ปูนซีเมนต์ 40 กก.", false],
    ["นมสด 2 ลิตร แพ็ค 6", "นมสด 2 ลิตร แพ็ค 12", false],
    ["iPad Air", "iPad Air 2", false],
    ["Galaxy Buds Pro", "Galaxy Buds Live", false],
  ],
};

for (const [title, options] of [
  ["Names as given", {}],
  ["With clean", { clean }],
  ["With clean and checkNumbers", { clean, checkNumbers: true }],
]) {
  console.log(`\n${title}`);
  for (const [group, pairs] of Object.entries(groups)) {
    const scored = pairs.map(([a, b, same]) => ({
      a,
      b,
      same,
      score: similarity(a, b, options),
    }));
    const total = scored.filter(({ same }) => same).length;
    console.log(
      `  ${group}: ${total} same, ${scored.length - total} different`,
    );
    for (const minScore of [0.6, 0.7, 0.8, 0.9]) {
      const wrong = scored.filter((p) => !p.same && p.score >= minScore);
      const missed = scored.filter((p) => p.same && p.score < minScore);
      console.log(
        `    minScore ${minScore}: ${wrong.length} wrong, ${missed.length} missed`,
      );
    }
    if (process.argv.includes("--pairs")) {
      for (const { a, b, same, score } of scored) {
        console.log(
          `      ${score.toFixed(2)} ${same ? "same     " : "different"} ${a} | ${b}`,
        );
      }
    }
  }
}
