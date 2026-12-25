import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync("planet-math.html", "utf8");
const alerts = [];

const dom = new JSDOM(html, {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  url: "https://game.test/",
  beforeParse(window) {
    const st = window.setTimeout.bind(window);
    window.setTimeout = (fn, ms, ...a) => st(fn, Math.max(0, Math.round((ms || 0) / 60)), ...a);
    window.alert = (m) => alerts.push(String(m));
    window.confirm = () => true;
    delete window.AudioContext;
    delete window.webkitAudioContext;
  }
});

const { window } = dom;
const document = window.document;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);
const active = (id) => $("#" + id).classList.contains("active");
const problems = [];
const check = (cond, msg) => { if (!cond) problems.push(msg); };

async function playRound(maxSteps = 400) {
  const stat = { right: 0, wrong: 0, questions: 0, seen: new Set() };
  let steps = 0;
  while (steps++ < maxSteps) {
    if (active("result")) { stat.finished = true; break; }
    const sheet = $("#sheet");
    if (sheet.classList.contains("open")) {
      const stepsLi = sheet.querySelectorAll("#sheetSteps li");
      check(stepsLi.length >= 2, "sheet missing explanation steps");
      check($("#sheetAns").innerHTML.includes("正确答案"), "sheet missing correct answer line");
      $("#sheetNext").click();
      await sleep(20);
      continue;
    }
    const opts = [...document.querySelectorAll("#opts .opt")];
    if (!opts.length) { await sleep(20); continue; }
    const qtext = $("#qtext").textContent.trim();
    check(qtext.length > 0, "empty question text");
    check(opts.length === 4, "expected 4 options, got " + opts.length);
    const labels = opts.map((o) => o.textContent.trim());
    check(new Set(labels).size === 4, "duplicate option labels: " + labels.join(" | "));
    stat.questions++;
    stat.seen.add(qtext);
    const pick = Math.floor(Math.random() * opts.length);
    opts[pick].click();
    await sleep(15);
    if ($("#sheet").classList.contains("open")) stat.wrong++;
    else stat.right++;
    await sleep(25);
  }
  if (!stat.finished) problems.push("round did not finish within step budget");
  return stat;
}

/* 1. 首页 */
await sleep(60);
check(document.querySelectorAll(".lv").length === 6, "home should list 6 levels, got " + document.querySelectorAll(".lv").length);
check(active("home"), "home should be active on load");

/* 2. 第 2 关（分数混合运算）整局跑通 */
document.querySelectorAll(".lv")[1].click();
await sleep(40);
check(active("battle"), "battle screen should be active after clicking a level");
const r2 = await playRound();

/* 3. 结算页字段齐全 + 星级是否写入 localStorage */
check($("#resTitle").textContent.trim().length > 0, "result title empty");
check($("#resStats").querySelectorAll(".stat").length === 3, "result should show 3 stats");
check(/^\d+$/.test($("#resStats").querySelector(".stat b").textContent.replace(/[^\d]/g, "")), "correct-count stat not numeric");
const saved = JSON.parse(window.localStorage.getItem("xingqiu-suanfa-v1") || "{}");
check(saved && saved.stars && typeof saved.stars.fracmix === "number", "stars for level 2 not persisted: " + JSON.stringify(saved && saved.stars));

/* 4. 错题本 */
$("#btnHome").click();
await sleep(30);
check(active("home"), "should be back on home after 回首页");
$("#btnBook").click();
await sleep(30);
const bookItems = document.querySelectorAll("#bookList .bitem");
check(bookItems.length === (saved.wrong || []).length, "wrong book list length mismatch: " + bookItems.length + " vs " + (saved.wrong || []).length);
if (bookItems.length) {
  bookItems[0].click();
  check(bookItems[0].classList.contains("open"), "wrong book item should expand on click");
  check(bookItems[0].querySelector("ol li"), "wrong book item missing explanation steps");
}

/* 5. 错题特训（只有错题本非空时） */
let reviewRan = false;
if (bookItems.length) {
  $("#btnReview").click();
  await sleep(40);
  check(active("battle"), "review mode should enter battle");
  const rr = await playRound();
  reviewRan = true;
  check(rr.questions > 0, "review mode asked no questions");
}

/* 6. 失败路径：故意全选错，验证心用完会结束 */
$("#btnHome").click();
await sleep(20);
document.querySelectorAll(".lv")[0].click();
await sleep(30);
let failSteps = 0, cameBackToResult = false;
while (failSteps++ < 120) {
  if (active("result")) { cameBackToResult = true; break; }
  if ($("#sheet").classList.contains("open")) { $("#sheetNext").click(); await sleep(20); continue; }
  const opts = [...document.querySelectorAll("#opts .opt")];
  if (!opts.length) { await sleep(20); continue; }
  opts[0].click();
  await sleep(25);
}
check(cameBackToResult, "game should end after hearts run out");

console.log(JSON.stringify({
  problems,
  alerts,
  roundLevel2: { questions: r2.questions, right: r2.right, wrong: r2.wrong },
  result: {
    title: $("#resTitle") ? document.title : null,
    stars: saved.stars,
    wrongBook: (saved.wrong || []).length
  },
  reviewRan,
  failPathReachedResult: cameBackToResult
}, null, 2));

process.exit(problems.length ? 1 : 0);
