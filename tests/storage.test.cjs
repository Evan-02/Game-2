const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");

const source = fs.readFileSync(path.join(__dirname, "../src/storage.js"), "utf8");

function makeStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  const window = {};
  vm.runInNewContext(source, {
    window,
    localStorage: {
      getItem: (key) => values.has(key) ? values.get(key) : null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key)
    }
  });
  return { api: window.MoneyQuestStorage, values };
}

test("new profile includes shared progression state", () => {
  const { api } = makeStorage();
  const state = api.load();
  assert.equal(state.version, 2);
  assert.equal(state.profile.coins, 0);
  assert.equal(state.profile.level, 1);
  assert.deepEqual(Array.from(state.exploration.visitedAreas), ["island"]);
  assert.equal(state.keys.shop, false);
  assert.equal(state.exploration.castleProgress, 0);
});

test("farm plots survive normalization while invalid crop ids are discarded", () => {
  const { api } = makeStorage();
  const state=api.normalize({version:2,kingdom:{gardenPlots:[{cropId:"berry",plantedAt:10,readyAt:50000,watered:true},{cropId:"hacked",plantedAt:-1,readyAt:1e20},null]}});
  assert.equal(state.kingdom.gardenPlots.length,3);
  assert.equal(state.kingdom.gardenPlots[0].cropId,"berry");
  assert.equal(state.kingdom.gardenPlots[0].watered,true);
  assert.equal(state.kingdom.gardenPlots[1],null);
});

test("version 1 saves migrate without losing scores, keys or accuracy", () => {
  const legacy = {
    version: 1,
    keys: { shop: true, forest: false },
    bestScores: { shop: 82, forest: 55 },
    attempts: { shop: 3, forest: 1 },
    accuracy: { shop: { correct: 8, total: 10 }, forest: { correct: 2, total: 3 } }
  };
  const { api } = makeStorage({ "money-quest-save-v1": JSON.stringify(legacy) });
  const state = api.load();
  assert.equal(state.version, 2);
  assert.equal(state.keys.shop, true);
  assert.equal(state.bestScores.shop, 82);
  assert.equal(state.bestScores.forest, 55);
  assert.equal(state.attempts.shop, 3);
  assert.equal(state.accuracy.shop.correct, 8);
  assert.equal(state.profile.coins, 0);
  assert.deepEqual(Object.keys(state.npcMemory), []);
});

test("new world state persists and clear resets game but keeps sound preference", () => {
  const { api } = makeStorage();
  const state = api.load();
  state.profile.coins = 35;
  state.npcMemory.shopkeeper = { met: true };
  state.npcMemory.banker = { met: true, interactions: 2, lastForestScore: 83, savingsPlan: "goal-saver", choices: [{ id: "save-first", at: 123 }] };
  state.quests.firstCoins = { complete: true };
  state.exploration.collectedCoins.push("island-c1");
  state.exploration.openedChests.push("island-cache-1");
  state.exploration.castleProgress = 2;
  state.exploration.tutorialComplete = true;
  assert.equal(api.saveProfile(state), true);
  api.setMuted(true);
  assert.equal(api.load().profile.coins, 35);
  assert.equal(api.load().npcMemory.shopkeeper.met, true);
  assert.equal(api.load().npcMemory.banker.lastForestScore, 83);
  assert.equal(api.load().npcMemory.banker.savingsPlan, "goal-saver");
  assert.equal(api.load().npcMemory.banker.choices[0].id, "save-first");
  assert.equal(api.load().quests.firstCoins.complete, true);
  assert.equal(api.load().exploration.collectedCoins[0], "island-c1");
  assert.equal(api.load().exploration.openedChests[0], "island-cache-1");
  assert.equal(api.load().exploration.castleProgress, 2);
  assert.equal(api.load().exploration.tutorialComplete, true);
  assert.equal(api.isMuted(), true);
  const reset = api.clear();
  assert.equal(reset.profile.coins, 0);
  assert.equal(reset.keys.shop, false);
  assert.equal(api.isMuted(), true);
});

test("daily island coin claims persist safely and old unique coin progress stays intact",()=>{
  const {api}=makeStorage();const state=api.load();
  state.exploration.collectedCoins.push("island-c9");
  state.exploration.coinClaims={"island-c1":"2026-12-16","island-c9":"2026-12-16","../../bad":"2026-12-16","island-c2":"not-a-date"};
  api.saveProfile(state);const loaded=api.load();
  assert.ok(loaded.exploration.collectedCoins.includes("island-c9"));
  assert.deepEqual({...loaded.exploration.coinClaims},{"island-c1":"2026-12-16","island-c9":"2026-12-16"});
  const legacy=makeStorage({"money-quest-save-v1":JSON.stringify({version:2,exploration:{collectedCoins:["island-c1","island-c8"]}})}).api.load();
  assert.deepEqual(Array.from(legacy.exploration.collectedCoins),["island-c1","island-c8"]);
  assert.match(legacy.exploration.coinClaims["island-c1"],/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(legacy.exploration.coinClaims["island-c8"],legacy.exploration.coinClaims["island-c1"]);
});

test("player wardrobe, job history, savings, rental and restored regions survive reload", () => {
  const { api } = makeStorage();
  const state=api.load();
  state.player={created:true,name:"芽芽",color:"#e2ad43"};
  state.kingdom.ownedOutfits=["cap","raincoat"];state.kingdom.equipped={hat:"cap",top:"raincoat",bag:""};
  state.kingdom.completedTasks=["2026-12-15:farmer"];state.kingdom.savings=75;
  state.kingdom.lastRentDate="2026-12-15";state.kingdom.rentEarned=16;
  state.kingdom.unlockedRegions=["village","farm","bank","forest"];
  api.saveProfile(state);
  const loaded=api.load();
  assert.equal(loaded.player.name,"芽芽");assert.equal(loaded.player.created,true);
  assert.deepEqual(Array.from(loaded.kingdom.ownedOutfits),["cap","raincoat"]);
  assert.equal(loaded.kingdom.equipped.top,"raincoat");
  assert.equal(loaded.kingdom.completedTasks[0],"2026-12-15:farmer");
  assert.equal(loaded.kingdom.savings,75);assert.equal(loaded.kingdom.rentEarned,16);
  assert.equal(loaded.kingdom.lastRentDate,"2026-12-15");
  assert.deepEqual(Array.from(loaded.kingdom.unlockedRegions),["village","farm","bank","forest"]);
});

test("gemstones, crafted jewelry, collected locations and workshop discovery persist safely", () => {
  const { api } = makeStorage();
  const state=api.load();state.kingdom.gemstones={amethyst:2,sapphire:3,emerald:1};
  state.kingdom.jewelry=[{id:"j-test-1",gemId:"amethyst",designId:"ring",quality:3,salePrice:61,settingCost:12}];
  state.exploration.collectedGems=["river-gem-amethyst"];state.exploration.visitedAreas.push("jewelry");
  api.saveProfile(state);const loaded=api.load();
  assert.equal(loaded.kingdom.gemstones.amethyst,2);assert.equal(loaded.kingdom.jewelry[0].salePrice,61);
  assert.deepEqual(Array.from(loaded.exploration.collectedGems),["river-gem-amethyst"]);
  assert.ok(loaded.exploration.visitedAreas.includes("jewelry"));
});

test("tampered save values are bounded and cannot inject markup into rendered counters", () => {
  const payload = { version: 2, keys: { shop: "<img src=x>", forest: true }, profile: { coins: "<svg onload=alert(1)>", xp: "9007199254740991", level: "<b>99</b>" }, inventory: { coupons: "<script>" }, bestScores: { shop: "<b>90</b>", forest: 140 }, accuracy: { shop: { correct: 999, total: 999 } }, exploration: { collectedCoins: ["../../secret"], visitedAreas: ["<script>"] }, npcMemory: { shopkeeper: "malformed" } };
  const state = makeStorage({ "money-quest-save-v1": JSON.stringify(payload) }).api.load();
  assert.equal(state.keys.shop, false);
  assert.equal(state.profile.coins, 0);
  assert.equal(state.profile.level, 10001);
  assert.equal(state.inventory.coupons, 0);
  assert.equal(state.bestScores.shop, 0);
  assert.equal(state.bestScores.forest, 100);
  assert.equal(state.accuracy.shop.correct, 10);
  assert.deepEqual(Array.from(state.exploration.collectedCoins), []);
  assert.deepEqual(Array.from(state.exploration.visitedAreas), []);
  assert.deepEqual(Object.keys(state.npcMemory), []);
});

test("legacy solved castle remains complete and invalid progress is bounded",()=>{
  const {api}=makeStorage({"money-quest-save-v1":JSON.stringify({version:2,exploration:{castleSolved:true,castleProgress:-20}})});
  assert.equal(api.load().exploration.castleProgress,5);
  const bounded=makeStorage({"money-quest-save-v1":JSON.stringify({version:2,exploration:{castleProgress:99}})}).api.load();
  assert.equal(bounded.exploration.castleProgress,4);
});

test("malformed and unsupported saves fall back safely", () => {
  const malformed = makeStorage({ "money-quest-save-v1": "{" }).api.load();
  const unsupported = makeStorage({ "money-quest-save-v1": JSON.stringify({ version: 99 }) }).api.load();
  assert.equal(malformed.version, 2);
  assert.equal(unsupported.version, 2);
  assert.equal(unsupported.profile.coins, 0);
});

test("shop business history persists safely across existing profile version 2 saves",()=>{
  const {api}=makeStorage();
  const state=api.normalize({version:2,kingdom:{business:{lastBusinessDay:"2026-12-15",bestProfit:45,daysOperated:3,ordersServed:12,totalProfit:-8}}});
  assert.deepEqual({...state.kingdom.business},{lastBusinessDay:"2026-12-15",bestProfit:45,daysOperated:3,ordersServed:12,totalProfit:-8});
  const bounded=api.normalize({version:2,kingdom:{business:{lastBusinessDay:"<script>",bestProfit:"oops",daysOperated:999,ordersServed:-10,totalProfit:1e20}}});
  assert.deepEqual({...bounded.kingdom.business},{lastBusinessDay:"",bestProfit:0,daysOperated:999,ordersServed:0,totalProfit:1000000});
});

test("investment practice history persists and rejects malformed outcomes",()=>{
  const {api}=makeStorage();const state=api.normalize({version:2,kingdom:{investmentLog:[{day:"2026-12-16",plantId:"sunflower",change:10},{day:"2026-12-16",plantId:"crystal",change:-40},{day:"2026-12-16",plantId:"hacked",change:999},{day:"bad",plantId:"orchard",change:25}]}});
  assert.deepEqual(Array.from(state.kingdom.investmentLog.map(entry=>`${entry.plantId}:${entry.change}`)),["sunflower:10","crystal:-40"]);
  state.kingdom.investmentLog.push({day:"2026-12-16",plantId:"orchard",change:25});api.saveProfile(state);
  assert.deepEqual(Array.from(api.load().kingdom.investmentLog.map(entry=>entry.change)),[10,-40,25]);
});

test("construction materials, placed objects and room decorations persist within safe bounds",()=>{
  const {api}=makeStorage();const state=api.load();
  state.kingdom.materials={wood:4,stone:2};
  state.kingdom.placedObjects=[{type:"lantern",x:20,z:18},{type:"wood-block",x:21,z:18}];
  state.kingdom.roomDecor=["bed","plant"];
  state.exploration.visitedAreas.push("home");api.saveProfile(state);
  const loaded=api.load();
  assert.deepEqual({...loaded.kingdom.materials},{wood:4,stone:2});
  assert.deepEqual(Array.from(loaded.kingdom.placedObjects.map(item=>`${item.type}:${item.x},${item.z}`)),["lantern:20,18","wood-block:21,18"]);
  assert.deepEqual(Array.from(loaded.kingdom.roomDecor),["bed","plant"]);
  assert.ok(loaded.exploration.visitedAreas.includes("home"));
  const bounded=api.normalize({version:2,kingdom:{materials:{wood:1e20,stone:-2},placedObjects:[{type:"lantern",x:999,z:12},{type:"hack",x:18,z:18},{type:"planter",x:18,z:18}],roomDecor:["bed","<script>","bed"]}});
  assert.deepEqual({...bounded.kingdom.materials},{wood:999,stone:0});
  assert.deepEqual(Array.from(bounded.kingdom.placedObjects.map(item=>item.type)),["planter"]);
  assert.deepEqual(Array.from(bounded.kingdom.roomDecor),["bed"]);
});
