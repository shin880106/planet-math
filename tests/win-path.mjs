import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync("planet-math.html", "utf8");
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  url: "https://game.test/",
  beforeParse(window) {
    const st = window.setTimeout.bind(window);
    window.setTimeout = (fn, ms, ...a) => st(fn, Math.max(0, Math.round((ms || 0) / 60)), ...a);
    window.alert = () => {};
    window.confirm = () => true;
    delete window.AudioContext;
    delete window.webkitAudioContext;
  }
});
const document = dom.window.document;
const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const check = (c, m) => { if (!c) problems.push(m); };

/* 只测第 1 关（纯整数四则），用题目文本算出正确答案，验证"全对 → 打死怪 → 3 星"的胜利路径 */
function solve(text) {
  const t = text.replace(/\s+/g, "");
  let m = t.match(/^(\d+)\+(\d+)=\?$/);
  if (m) return Number(m[1]) + Number(m[2]);
  m = t.match(/^(\d+)−(\d+)=\?$/);
  if (m) return Number(m[1]) - Number(m[2]);
  m = t.match(/^(\d+)×(\d+)=\?$/);
  if (m) return Number(m[1]) * Number(m[2]);
  return null;
}

await sleep(50);
document.querySelectorAll(".lv")[0].click();
await sleep(40);

let asked = 0, guard = 0, mistakes = 0;
while (guard++ < 300) {
  if ($("#result").classList.contains("active")) break;
  const opts = [...document.querySelectorAll("#opts .opt")];
  if (!opts.length) { await sleep(20); continue; }
  const ans = solve($("#qtext").textContent.trim());
  check(ans !== null, "could not parse level-1 question: " + $("#qtext").textContent.trim());
  const target = opts.find((o) => o.textContent.replace(/^[A-D]\s*/, "").trim() === String(ans));
  asked++;
  if (!target) { problems.push("correct answer " + ans + " not among options for " + $("#qtext").textContent.trim()); break; }
  target.click();
  await sleep(30);
  if ($("#sheet").classList.contains("open")) { mistakes++; $("#sheetNext").click(); await sleep(20); }
  await sleep(30);
}

check(mistakes === 0, "solver made " + mistakes + " mistakes");
check($("#resTitle").textContent.includes("错题怪被打败"), "expected victory title, got: " + $("#resTitle").textContent);
check([...document.querySelectorAll("#resStars i.on")].length === 3, "expected 3 stars for all-correct run");
check(asked >= 6 && asked <= 10, "unexpected question count: " + asked);
check(($("#resWrong") || {}).textContent.includes("全对"), "expected no-mistake message on result");
const saved = JSON.parse(dom.window.localStorage.getItem("xingqiu-suanfa-v1") || "{}");
check(saved.stars && saved.stars.l1 === 3, "level 1 stars should be 3, got " + JSON.stringify(saved.stars));

console.log(JSON.stringify({ problems, asked, mistakes, title: $("#resTitle").textContent, starsShown: document.querySelectorAll("#resStars i.on").length, starsSaved: saved.stars }, null, 2));
process.exit(problems.length ? 1 : 0);
