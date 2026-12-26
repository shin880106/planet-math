import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync("rpg.html", "utf8");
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
const active = (id) => $("#" + id).classList.contains("active");
const problems = [];
const check = (c, m) => { if (!c) problems.push(m); };

await sleep(60);
check(active("title"), "title screen should be active on load");
check(document.querySelectorAll("#heroGrid .hero").length === 4, "expected 4 heroes");
check(document.querySelectorAll("#questGrid .quest").length === 6, "expected 6 quests");

/* 1. 全对路径：第 1 卷 -> 胜利 -> 3 星 -> 招募同伴 */
document.querySelectorAll("#questGrid .quest")[0].click();
await sleep(40);
check(active("battle"), "battle should start after picking a quest");
check($("#heroBody").textContent.length > 0, "hero avatar empty");
check($("#enemyBody").textContent.length > 0, "enemy avatar empty");

let asked = 0, guard = 0;
while (guard++ < 400) {
  if (active("result")) break;
  const opts = [...document.querySelectorAll("#opts .opt")];
  if (!opts.length) { await sleep(20); continue; }
  asked++;
  const idx = dom.window.__pm.answer();
  check(idx >= 0, "test hook returned -1");
  opts[idx].click();
  await sleep(25);
  if ($("#sheet").classList.contains("open")) { problems.push("correct answer opened the explanation sheet"); $("#sheetNext").click(); await sleep(20); }
  await sleep(25);
}
check(active("result"), "did not reach the result screen");
const winTitle = $("#resTitle").textContent;
check(winTitle.includes("斩妖凯旋"), "expected win title, got: " + winTitle);
check(document.querySelectorAll("#resStars i.on").length === 3, "expected 3 stars on all-correct run");
check($("#resScroll").textContent.includes("满分解题秘籍"), "victory should show the secret scroll");
check($("#resScroll").querySelectorAll("mark").length >= 3, "secret scroll should have gold highlights");
check($("#resRecruit").style.display !== "none", "a new companion should join after first clear");
const db1 = JSON.parse(dom.window.localStorage.getItem("suanxue-qixia-v1") || "{}");
check(db1.cleared && db1.cleared.circle === 3, "cleared stars not saved: " + JSON.stringify(db1.cleared));
check(db1.party && db1.party.length === 2, "party should grow to 2, got " + JSON.stringify(db1.party));

/* 2. 回出征台 -> 已通关计数 & 主角选择 */
$("#btnHome").click();
await sleep(40);
check(active("title"), "should be back on the title screen");
check($("#clearCount").textContent.includes("1 / 6"), "clear counter wrong: " + $("#clearCount").textContent);
check(document.querySelectorAll("#heroGrid .hero").length === 4, "hero grid should re-render");

/* 3. 秘籍阁 */
$("#btnGal").click();
await sleep(30);
check(active("gallery"), "gallery should open");
check(document.querySelectorAll("#galList .scrollcard").length === 1, "gallery should list 1 cleared scroll");
check($("#galList").textContent.includes("圆"), "gallery scroll should mention the unit");
$("#btnGalBack").click();
await sleep(20);

/* 4. 全错路径：血量归零 -> 失败结算，且有讲解 */
document.querySelectorAll("#questGrid .quest")[1].click();
await sleep(40);
let wrongSteps = 0, sheetSeen = 0;
while (wrongSteps++ < 300) {
  if (active("result")) break;
  const opts = [...document.querySelectorAll("#opts .opt")];
  if (!opts.length) { await sleep(20); continue; }
  const right = dom.window.__pm.answer();
  const pick = (right + 1) % opts.length;
  opts[pick].click();
  await sleep(25);
  if ($("#sheet").classList.contains("open")) {
    sheetSeen++;
    check($("#sheetSteps").querySelectorAll("li").length >= 2, "explanation sheet lacks steps");
    check($("#sheetAns").textContent.includes("正确答案"), "explanation sheet lacks the correct answer");
    $("#sheetNext").click();
    await sleep(20);
  }
  await sleep(20);
}
check(active("result"), "all-wrong run should end on a result screen");
check(!$("#resTitle").textContent.includes("斩妖凯旋"), "all-wrong run should not be a victory");
check(sheetSeen >= 5, "expected several explanation sheets on wrong answers, got " + sheetSeen);
check(document.querySelectorAll("#resStars i.on").length === 0, "all-wrong run should show 0 stars");

/* 5. 再来一局按钮可用 */
$("#btnAgain").click();
await sleep(40);
check(active("battle"), "再战这一卷 should restart the battle");

console.log(JSON.stringify({
  problems,
  winRun: { asked, title: winTitle, party: db1.party, cleared: db1.cleared },
  wrongRun: { sheets: sheetSeen, title: $("#resTitle").textContent }
}, null, 1));
process.exit(problems.length ? 1 : 0);
