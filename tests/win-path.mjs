import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync("planet-math.html", "utf8");
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  url: "https://game.test/?test=1",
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
const pm = dom.window.__pm;
check(pm && typeof pm.answer === "function", "test hook ?test=1 not available");

const levelIds = ["circle", "fracmix", "percent", "ratio", "percentapp", "mix"];
const report = {};

for (let li = 0; li < levelIds.length; li++) {
  if (li === 0) { await sleep(60); } else { $("#btnAgain") && null; }
  document.querySelectorAll(".lv")[li].click();
  await sleep(40);
  let asked = 0, guard = 0;
  while (guard++ < 300) {
    if ($("#result").classList.contains("active")) break;
    const opts = [...document.querySelectorAll("#opts .opt")];
    if (!opts.length) { await sleep(20); continue; }
    const idx = dom.window.__pm.answer();
    check(idx >= 0 && idx < 4, "hook returned bad index " + idx);
    check(new Set(opts.map((o) => o.textContent.trim())).size === 4, "duplicate option labels in " + levelIds[li]);
    asked++;
    opts[idx].click();
    await sleep(30);
    if ($("#sheet").classList.contains("open")) { problems.push(levelIds[li] + ": correct answer was judged wrong"); $("#sheetNext").click(); await sleep(20); }
    await sleep(25);
  }
  const title = $("#resTitle").textContent;
  const stars = document.querySelectorAll("#resStars i.on").length;
  report[levelIds[li]] = { asked, title, stars };
  check(title.includes("错题怪被打败"), levelIds[li] + ": expected victory title, got " + title);
  check(stars === 3, levelIds[li] + ": expected 3 stars, got " + stars);
  check(asked >= 5 && asked <= 10, levelIds[li] + ": unexpected question count " + asked);
  if (li < levelIds.length - 1) { $("#btnHome").click(); await sleep(30); }
}

const saved = JSON.parse(dom.window.localStorage.getItem("xingqiu-suanfa-v1") || "{}");
check(levelIds.every((id) => saved.stars[id] === 3), "not all level stars persisted: " + JSON.stringify(saved.stars));

console.log(JSON.stringify({ problems, report, savedStars: saved.stars }, null, 1));
process.exit(problems.length ? 1 : 0);
