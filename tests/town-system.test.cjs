const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");

const source = fs.readFileSync(path.join(__dirname, "../src/town-system.js"), "utf8");
const window = {};
vm.runInNewContext(source, { window, Date });
const town = window.MoneyQuestTown;
const profile = (coins) => ({ profile: { coins, xp: 0, level: 1 }, buildings: {}, kingdom: { houseParts: [], housePartsPaid: 0 }, exploration: { visitedAreas: ["island"] } });
const assembleHouse = (state) => ["foundation", "walls", "roof"].forEach(id => town.buyHousePart(state,id));

test("first house requires all three budgeted components", () => {
  const state = profile(99);
  town.buyHousePart(state,"foundation"); town.buyHousePart(state,"walls");
  assert.equal(town.build(state,"house").ok,false);
  assert.equal(state.profile.coins,24);
  state.profile.coins=25;
  town.buyHousePart(state,"roof");
  const result=town.build(state,"house");
  assert.equal(result.ok,true);
  assert.equal(state.profile.coins,0);
  assert.equal(state.buildings.house.level,1);
  assert.equal(state.exploration.visitedAreas.includes("town"),true);
  assert.equal(state.profile.xp,15);
});

test("prerequisites prevent locked construction without spending coins", () => {
  const state=profile(1000);
  const result=town.build(state,"vault");
  assert.equal(result.ok,false);
  assert.match(result.reason,/小鎮商店和小鎮銀行/);
  assert.equal(state.profile.coins,1000);
});

test("buildings unlock in order and upgrades alter levels and costs", () => {
  const state=profile(2500);
  assembleHouse(state);town.build(state,"house");
  assert.equal(town.quote(state,"shop").valid,true);
  town.build(state,"shop");
  town.build(state,"bank");
  assert.equal(town.quote(state,"vault").valid,true);
  const upgrade=town.build(state,"house");
  assert.equal(upgrade.level,2);
  assert.equal(upgrade.cost,160);
  assert.equal(town.progress(state).built,3);
  assert.equal(town.progress(state).upgrades,1);
});

test("building level caps prevent further purchases", () => {
  const state=profile(10000);
  assembleHouse(state);town.build(state,"house");town.build(state,"house");town.build(state,"house");
  const coins=state.profile.coins;
  assert.equal(town.build(state,"house").ok,false);
  assert.equal(state.profile.coins,coins);
  assert.equal(town.quote(state,"house").maxed,true);
});

test("building materials can be bought, placed on the grid and recovered", () => {
  const state=profile(100);
  state.kingdom.materials={wood:0,stone:0};state.kingdom.placedObjects=[];
  assert.equal(town.buyMaterial(state,"wood").ok,true);
  assert.equal(town.buyMaterial(state,"stone").total,8);
  assert.equal(state.profile.coins,86);
  assert.equal(town.placeObject(state,"lantern",20,18).ok,true);
  assert.deepEqual({...state.kingdom.materials},{wood:0,stone:0});
  assert.equal(town.placeObject(state,"planter",20,18).ok,false);
  const recovered=town.salvageObject(state,0);
  assert.equal(recovered.ok,true);
  assert.deepEqual({...state.kingdom.materials},{wood:1,stone:1});
  assert.equal(state.kingdom.placedObjects.length,0);
});

test("construction rejects out of bounds coordinates, missing materials and unknown objects", () => {
  const state=profile(100);state.kingdom.materials={wood:0,stone:0};state.kingdom.placedObjects=[];
  assert.equal(town.placeObject(state,"wood-block",15,18).ok,false);
  assert.equal(town.placeObject(state,"wood-block",18,18).ok,false);
  assert.equal(town.placeObject(state,"unknown",20,18).ok,false);
  assert.equal(town.buyMaterial(state,"gold").ok,false);
  assert.equal(state.profile.coins,100);
});

test("room decorations require a house, persist as owned items and charge once", () => {
  const state=profile(150);state.kingdom.materials={wood:0,stone:0};state.kingdom.placedObjects=[];state.kingdom.roomDecor=[];
  assert.equal(town.buyRoomDecor(state,"bed").ok,false);
  assembleHouse(state);town.build(state,"house");
  const purchase=town.buyRoomDecor(state,"bed");
  assert.equal(purchase.ok,true);assert.equal(state.profile.coins,32);
  assert.equal(town.buyRoomDecor(state,"bed").ok,false);
  assert.deepEqual(Array.from(state.kingdom.roomDecor),["bed"]);
});
