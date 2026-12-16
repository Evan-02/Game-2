const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");

const source = fs.readFileSync(path.join(__dirname, "../src/npc-system.js"), "utf8");
function api() {
  const window = {};
  vm.runInNewContext(source, { window, Date });
  return window.MoneyQuestNPCs;
}
function state() {
  return {
    keys: { shop: false, forest: false }, bestScores: { shop: null, forest: null },
    accuracy: { forest: { correct: 0, total: 3 } }, npcMemory: {}, quests: {}, buildings: {}
  };
}

test("NPC remembers first and later meetings", () => {
  const npcs = api(), player = state();
  npcs.interact(player, "shopkeeper", 100);
  assert.equal(npcs.dialogue(player, "shopkeeper").text.includes("歡迎來到我的商店"), true);
  npcs.interact(player, "shopkeeper", 200);
  assert.equal(player.npcMemory.shopkeeper.interactions, 2);
  assert.equal(player.npcMemory.shopkeeper.lastVisit, 200);
  assert.equal(npcs.dialogue(player, "shopkeeper").text.includes("又見面了"), true);
});

test("saved choices create different follow-up teaching dialogue", () => {
  const npcs = api(), player = state();
  npcs.interact(player, "banker", 100);
  assert.equal(npcs.choose(player, "banker", "save-first"), true);
  assert.equal(npcs.dialogue(player, "banker").text.includes("先為目標存一筆"), true);
  npcs.choose(player, "banker", "all-invest");
  assert.equal(npcs.dialogue(player, "banker").text.includes("沒有保證"), true);
  assert.equal(npcs.choose(player, "banker", "not-a-real-choice"), false);
});

test("budget mistakes and completed learning tasks affect NPC reactions", () => {
  const npcs = api(), player = state();
  npcs.recordBudgetAttempt(player);
  assert.equal(npcs.dialogue(player, "shopkeeper").text.includes("曾想把超出預算"), true);
  npcs.interact(player, "shopkeeper", 100);
  player.quests.coinScout = { status: "complete" };
  assert.equal(npcs.dialogue(player, "shopkeeper").text.includes("幫忙找回金幣"), true);
});

test("game results update bank and forest guardian memories", () => {
  const npcs = api(), player = state();
  npcs.recordResult(player, "shop", { score: 86, budgetCorrect: true, needCount: 3 });
  assert.equal(player.npcMemory.shopkeeper.lastShopping.score, 86);
  npcs.recordResult(player, "forest", { score: 80, answers: { risk: 1, balance: 1 } });
  assert.equal(player.npcMemory.banker.lastForestScore, 80);
  assert.equal(player.npcMemory.guardian.riskQuizCorrect, true);
});

test("NPCs use saved shopping, quiz, building and score history in follow-up dialogue",()=>{
  const npcs=api(),player=state();
  npcs.recordResult(player,"shop",{score:48,budgetCorrect:false,needCount:2});
  assert.match(npcs.dialogue(player,"shopkeeper").text,/預算計算還能再檢查/);
  npcs.choose(player,"architect","save-build-fund");
  assert.match(npcs.dialogue(player,"architect").text,/房子需要 100 枚金幣/);
  npcs.recordResult(player,"forest",{score:42,answers:{risk:0,balance:2}});
  assert.match(npcs.dialogue(player,"banker").text,/得了 42 分/);
  assert.match(npcs.dialogue(player,"guardian").text,/風險題還需要練習/);
  npcs.recordResult(player,"forest",{score:96,answers:{risk:1,balance:1}});
  assert.match(npcs.dialogue(player,"guardian").text,/答對了投資風險題/);
});

test("NPC quest choices persist and unlock the matching activity",()=>{
  const npcs=api(),player=state();
  assert.equal(npcs.choose(player,"shopkeeper","accept-shopping-challenge"),true);
  assert.equal(player.quests.shoppingChallenge.status,"active");
  assert.equal(npcs.choose(player,"banker","accept-savings-task"),true);
  assert.equal(player.quests.bankerSavings.status,"active");
  assert.equal(npcs.choose(player,"guardian","accept-risk-task"),true);
  assert.equal(player.quests.riskChallenge.status,"active");
  assert.equal(npcs.choose(player,"architect","save-build-fund"),true);
  assert.equal(player.quests.townBuild.status,"active");
});

test("hidden market fairy rewards a player only after a completed job",()=>{
  const npcs=api(),player=state();
  assert.equal(npcs.definitions.marketfairy.name,"市場精靈");
  assert.match(npcs.dialogue(player,"marketfairy").text,/先去完成一份工作/);
  player.kingdom={completedTasks:["2026-12-15:recycle"]};
  assert.match(npcs.dialogue(player,"marketfairy").text,/每天會變/);
  player.quests.marketFairy={rewardClaimed:true};
  assert.match(npcs.dialogue(player,"marketfairy").text,/已經拿到我的小禮物/);
});
