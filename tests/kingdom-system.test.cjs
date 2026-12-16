const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");

function kingdom() {
  const window = {};
  for (const name of ["storage.js", "kingdom-system.js"]) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src", name), "utf8"), { window, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, Date, Math });
  const state = window.MoneyQuestStorage.load(); window.MoneyQuestKingdom.ensure(state);
  return { api: window.MoneyQuestKingdom, storage: window.MoneyQuestStorage, state };
}

test("jobs pay the shared wallet once per job each day", () => {
  const { api, state } = kingdom();
  const first = api.doJob(state, "recycle", new Date(2026, 11, 14));
  assert.equal(first.ok, true); assert.equal(state.profile.coins, 24);
  assert.equal(api.doJob(state, "recycle", new Date(2026, 11, 14)).ok, false);
  assert.equal(api.doJob(state, "courier", new Date(2026, 11, 14)).ok, true);
  assert.equal(state.profile.coins, 54);
});

test("recycling work classifies hands-on items and rejects wrong bins", () => {
  const { api } = kingdom();
  assert.equal(api.sortRecyclable("bottle","plastic").correct,true);
  assert.equal(api.sortRecyclable("battery","special").correct,true);
  assert.equal(api.sortRecyclable("battery","compost").correct,false);
  assert.equal(api.sortRecyclable("unknown","paper").valid,false);
});

test("garden planting, watering and harvest charge costs and pay produce through persistent plots", () => {
  const { api, state } = kingdom(); state.profile.coins=20;
  const planted=api.plantCrop(state,0,"carrot",1000);
  assert.equal(planted.ok,true); assert.equal(state.profile.coins,15);
  assert.equal(api.plantCrop(state,0,"berry",1000).ok,false,"occupied plots cannot be replanted");
  assert.equal(api.harvestCrop(state,0,2000).ok,false,"unripe crops cannot be harvested");
  const watered=api.waterCrop(state,0,2000);
  assert.equal(watered.ok,true); assert.equal(watered.readyAt,22000);
  assert.equal(api.waterCrop(state,0,3000).ok,false,"a plot can only be watered once");
  assert.equal(api.harvestCrop(state,0,21999).ok,false);
  const harvest=api.harvestCrop(state,0,22000);
  assert.equal(harvest.quantity,2); assert.equal(state.kingdom.inventory.carrot,2); assert.equal(state.kingdom.gardenPlots[0],null);
});

test("different crops have different seed prices and growth periods", () => {
  const { api, state } = kingdom(); state.profile.coins=100;
  api.plantCrop(state,0,"carrot",1000); api.plantCrop(state,1,"berry",1000); api.plantCrop(state,2,"grain",1000);
  assert.equal(state.profile.coins,81);
  assert.ok(state.kingdom.gardenPlots[0].readyAt < state.kingdom.gardenPlots[2].readyAt);
  assert.ok(state.kingdom.gardenPlots[2].readyAt < state.kingdom.gardenPlots[1].readyAt);
});

test("farm and cooking sales report profits after allocating real ingredient costs", () => {
  const { api, state } = kingdom(); state.profile.coins=100;
  api.plantCrop(state,0,"carrot",0);api.harvestCrop(state,0,30000);
  assert.equal(state.kingdom.inventoryCost.carrot,5);
  const date=new Date();
  const market=api.rollMarket(state,date);
  const sale=api.trade(state,"carrot",1,"sell",date);
  assert.equal(sale.profit,market.carrot-3,"half of the five-coin seed cost is allocated to one carrot");
  const cooked=api.cook(state,"soup");
  assert.equal(cooked.ok,true);assert.equal(cooked.ingredientCost,2+market.carrot);
  const meal=api.sellMeal(state,"soup");
  assert.equal(meal.profit,api.RECIPES.soup.sale-meal.costBasis);
});

test("kitchen cooking requires prepared ingredients and customer pricing can be retried", () => {
  const { api, state } = kingdom(); state.profile.coins=100;
  const missing=api.cook(state,"soup",{purchaseMissing:false});
  assert.equal(missing.ok,false);assert.match(missing.reason,/投資花園|環保農田/);
  state.kingdom.inventory.carrot=2;state.kingdom.inventoryCost.carrot=16;
  const cooked=api.cook(state,"soup",{purchaseMissing:false});
  assert.equal(cooked.ok,true);assert.equal(cooked.cost,0);assert.equal(state.kingdom.inventory.carrot,0);
  const coins=state.profile.coins,stock=state.kingdom.inventory.soup;
  const rejected=api.sellMeal(state,"soup",45);
  assert.equal(rejected.sold,false);assert.equal(state.profile.coins,coins);assert.equal(state.kingdom.inventory.soup,stock);
  assert.match(rejected.reason,/料理還留在架上/);
  assert.equal(api.sellMeal(state,"soup",101).ok,false,"invalid prices are rejected");
  const sale=api.sellMeal(state,"soup",30);
  assert.equal(sale.sold,true);assert.equal(sale.price,30);assert.equal(sale.profit,14);assert.equal(state.profile.coins,coins+30);
});
test("shop shift prices change demand, shared wallet and profit, and settle only once", () => {
  const { api, state } = kingdom(); state.profile.coins=500;
  const date=new Date(2026,11,15), session=api.beginShopDay(state,date);
  assert.equal(session.ok,true);
  const quote=api.quoteShopOrder(session);
  const first=api.offerShopPrice(session,5);
  assert.equal(first.status,"sold"); assert.equal(first.profit,5-quote.ingredientsCost);
  assert.equal(session.coins,500-first.cashCost+5);
  for(let i=1;i<5;i++)assert.equal(api.offerShopPrice(session,100).status,"left");
  assert.equal(session.completed,true);
  assert.equal(state.profile.coins,500,"session changes remain staged until settlement");
  const result=api.finishShopDay(state,session);
  assert.equal(result.ok,true); assert.equal(result.served,1); assert.equal(state.profile.coins,session.coins);
  assert.equal(state.kingdom.business.daysOperated,1);
  assert.equal(api.finishShopDay(state,session).ok,false);
  assert.equal(api.beginShopDay(state,date).ok,false,"the same day cannot mint a second shift");
});

test("daily rent requires a built shop, pays once, and scales with shop level", () => {
  const { api, state } = kingdom(); state.profile.coins = 20;
  assert.equal(api.claimRent(state, new Date(2026, 11, 14)).ok, false);
  state.buildings.shop = { level: 2 };
  const first = api.claimRent(state, new Date(2026, 11, 14));
  assert.equal(first.ok, true); assert.equal(first.amount, 16); assert.equal(state.profile.coins, 36);
  assert.equal(api.claimRent(state, new Date(2026, 11, 14)).ok, false);
  assert.equal(api.claimRent(state, new Date(2026, 11, 15)).amount, 16);
  assert.equal(state.kingdom.rentEarned, 32);
});

test("farm work is removed while the garden crop loop remains playable", () => {
  const { api, state } = kingdom();
  assert.equal(api.JOBS.farmer, undefined);
  assert.equal(api.doJob(state, "farmer", new Date(2026, 11, 14)).ok, false);
  assert.equal(state.kingdom.inventory.carrot, 0);
  state.profile.coins = 10;
  const planted = api.plantCrop(state, 0, "carrot", 1000);
  assert.equal(planted.ok, true); assert.equal(planted.cost, 5);
  assert.equal(api.harvestCrop(state, 0, 31000).quantity, 2);
  const price = api.rollMarket(state, new Date(2026, 11, 14)).carrot;
  assert.equal(api.trade(state, "carrot", 1, "sell", new Date(2026, 11, 14)).ok, true);
  assert.equal(state.profile.coins, 5 + price);
  assert.equal(api.trade(state, "berry", 2, "sell", new Date(2026, 11, 14)).ok, false);
});

test("market prices are stable during a day and refresh the next day", () => {
  const { api, state } = kingdom();
  const first = api.rollMarket(state, new Date(2026, 11, 14));
  assert.deepEqual({ ...api.rollMarket(state, new Date(2026, 11, 14)) }, { ...first });
  assert.notEqual(api.dayKey(new Date(2026, 11, 14)), api.dayKey(new Date(2026, 11, 15)));
  assert.ok(Object.values(api.rollMarket(state, new Date(2026, 11, 15))).every(value => value > 0));
});

test("investment garden market trades produce, cooked food, gemstones, and jewelry at daily quotes", () => {
  const { api, state } = kingdom();
  const date = new Date(2026, 11, 15);
  state.profile.coins = 500;
  const first = api.investmentMarket(state, date);
  assert.ok(first.items.some(item => item.kind === "produce" && item.id === "carrot"));
  assert.ok(first.items.some(item => item.kind === "food" && item.id === "soup"));
  assert.ok(first.items.some(item => item.kind === "gem" && item.id === "gem-amethyst"));
  assert.ok(first.items.some(item => item.kind === "jewelry-stock" && item.id === "stock-ring-amethyst"));
  assert.deepEqual(api.investmentMarket(state, date).items.map(item => item.price), first.items.map(item => item.price), "quotes stay stable within the same day");
  assert.ok(first.items.every(item => item.change === item.price - item.previous && ["up","down","flat"].includes(item.trend)), "each quote reports a daily delta and direction");
  const nextDay = api.investmentMarket(state, new Date(2026, 11, 16));
  for (const item of nextDay.items) {
    const prior = first.items.find(entry => entry.id === item.id);
    if (prior) assert.equal(item.previous, prior.price, `${item.label} compares with yesterday's quote`);
  }

  const cropQuote = first.items.find(item => item.id === "carrot").price;
  assert.equal(api.tradeInvestmentItem(state, "carrot", "buy", date).total, cropQuote);
  const cropSale = api.tradeInvestmentItem(state, "carrot", "sell", date);
  assert.equal(cropSale.ok, true); assert.equal(cropSale.profit, 0); assert.equal(state.kingdom.inventory.carrot, 0);

  const mealQuote = first.items.find(item => item.id === "soup").price;
  assert.equal(api.tradeInvestmentItem(state, "soup", "buy", date).total, mealQuote);
  const mealSale = api.tradeInvestmentItem(state, "soup", "sell", date);
  assert.equal(mealSale.ok, true); assert.equal(mealSale.profit, 0); assert.equal(state.kingdom.inventory.meal, 0);

  assert.equal(api.tradeInvestmentItem(state, "gem-amethyst", "buy", date).ok, true);
  assert.equal(api.tradeInvestmentItem(state, "gem-amethyst", "sell", date).profit, 0);
  assert.equal(api.tradeInvestmentItem(state, "stock-ring-amethyst", "buy", date).ok, true);
  const jewelry = state.kingdom.jewelry.at(-1);
  const jewelryQuote = api.investmentMarket(state, date).items.find(item => item.id === `jewel-${jewelry.id}`).price;
  const jewelrySale = api.tradeInvestmentItem(state, `jewel-${jewelry.id}`, "sell", date);
  assert.equal(jewelrySale.ok, true); assert.equal(jewelrySale.total, jewelryQuote);
  assert.equal(state.kingdom.jewelry.length, 0);
  assert.notEqual(api.investmentMarket(state, new Date(2026, 11, 16)).day, first.day);
});

test("savings transfer cannot create or spend money", () => {
  const { api, state } = kingdom(); state.profile.coins = 40;
  assert.equal(api.deposit(state, 41).ok, false); assert.equal(state.profile.coins, 40);
  assert.equal(api.deposit(state, 25).goalReached, false);
  assert.equal(state.profile.coins, 15); assert.equal(state.kingdom.savings, 25);
  assert.equal(api.withdraw(state, 30).ok, false);
  assert.equal(api.withdraw(state, 10).ok, true); assert.equal(state.profile.coins, 25);
});

test("cooking pays missing ingredients and converts them to a meal", () => {
  const { api, state } = kingdom(); state.profile.coins = 100;
  const result = api.cook(state, "soup");
  assert.equal(result.ok, true); assert.equal(state.kingdom.inventory.meal, 1);
  assert.equal(state.kingdom.inventory.soup, 1);
  assert.equal(state.kingdom.inventory.carrot, 0); assert.equal(state.profile.coins, 100 - result.cost);
  assert.equal(api.sellMeal(state, "soup").ok, true); assert.equal(state.profile.coins, 126 - result.cost);
});

test("wardrobe purchases are real, one-time, and require ownership to equip", () => {
  const { api, state } = kingdom(); state.profile.coins = 80;
  assert.equal(api.equip(state, "cap"), false);
  assert.equal(api.buyOutfit(state, "cap").ok, true); assert.equal(state.profile.coins, 45);
  assert.equal(api.buyOutfit(state, "cap").ok, false);
  assert.equal(api.equip(state, "cap"), true); assert.equal(state.kingdom.equipped.hat, "cap");
});

test("river gems become jewelry only after all processing steps and sell for real profit", () => {
  const { api, state } = kingdom(); state.profile.coins = 80;
  assert.equal(api.collectGem(state,"amethyst").ok,true);
  assert.equal(state.kingdom.gemstones.amethyst,1);
  assert.equal(api.collectGem(state,"unknown").ok,false);
  assert.equal(api.craftJewelry(state,"amethyst","ring",3).ok,false,"incomplete work cannot consume materials");
  assert.equal(api.craftJewelry(state,"amethyst","ring",4).ok,true);
  assert.equal(state.kingdom.gemstones.amethyst,0); assert.equal(state.profile.coins,68);
  const item=state.kingdom.jewelry[0]; assert.equal(item.salePrice,61);
  const sale=api.sellJewelry(state,item.id);
  assert.equal(sale.ok,true); assert.equal(sale.revenue,61); assert.equal(sale.profit,49);
  assert.equal(state.profile.coins,129); assert.equal(state.kingdom.jewelry.length,0);
  assert.equal(api.sellJewelry(state,item.id).ok,false,"an item cannot be sold twice");
});

test("jewelry crafting checks its setting budget and gemstone inventory", () => {
  const { api, state } = kingdom(); state.profile.coins=10;
  assert.equal(api.craftJewelry(state,"sapphire","pendant",4).ok,false);
  state.kingdom.gemstones.sapphire=1;
  assert.equal(api.craftJewelry(state,"sapphire","pendant",4).ok,false,"missing setting money must not consume a gem");
  assert.equal(state.kingdom.gemstones.sapphire,1); assert.equal(state.profile.coins,10);
});

test("legacy progress and new kingdom profile both normalize", () => {
  const { storage, state } = kingdom();
  const normalized = storage.normalize({ version: 2, keys: { shop: true }, bestScores: { shop: 88 }, player: { created: true, name: "小勇者<script>", color: "#aabbcc" }, kingdom: { savings: 90, ownedOutfits: ["cap", "bad"], unlockedRegions: ["village", "<script>"] } });
  assert.equal(normalized.keys.shop, true); assert.equal(normalized.bestScores.shop, 88);
  assert.equal(normalized.player.name, "小勇者script"); assert.equal(normalized.player.color, "#aabbcc");
  assert.equal(normalized.kingdom.savings, 90); assert.deepEqual(Array.from(normalized.kingdom.ownedOutfits), ["cap"]);
  assert.deepEqual(Array.from(normalized.kingdom.unlockedRegions), ["village"]);
});

test("prepared kitchen stock is sold one customer at a time at player-set prices with its recorded cost", () => {
  const { api, state } = kingdom();
  state.profile.coins = 100;
  state.kingdom.inventory.soup = 2;
  state.kingdom.inventory.meal = 2;
  state.kingdom.inventoryCost.soup = 13;
  const session = api.beginShopDay(state, new Date(2026, 11, 16));
  const remaining = { soup: 2, tart: 0 };
  session.orders = session.orders.filter(order => { if (!remaining[order.recipe]) return false; remaining[order.recipe]--; return true; });
  assert.equal(session.orders.length, 2);
  const firstQuote = api.quoteShopOrder(session, session.orders[0]);
  assert.equal(firstQuote.prepared, true);
  assert.equal(firstQuote.ingredientsCost, 7);
  const first = api.offerShopPrice(session, 25);
  assert.equal(first.status, "sold");
  assert.equal(first.price, 25);
  assert.equal(first.cost, 7);
  assert.equal(session.inventory.soup, 1);
  const secondQuote = api.quoteShopOrder(session, session.orders[1]);
  assert.equal(secondQuote.ingredientsCost, 6);
  const second = api.offerShopPrice(session, 30);
  assert.equal(second.status, "sold");
  assert.equal(second.price, 30);
  assert.equal(second.cost, 6);
  const result = api.finishShopDay(state, session);
  assert.equal(result.served, 2);
  assert.equal(result.profit, 42);
  assert.equal(state.kingdom.inventory.soup, 0);
  assert.equal(state.kingdom.inventory.meal, 0);
  assert.equal(state.kingdom.inventoryCost.soup, 0);
  assert.equal(state.profile.coins, 155);
});
