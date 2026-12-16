const fs=require("node:fs");const path=require("node:path");const vm=require("node:vm");
const test=require("node:test");const assert=require("node:assert/strict");
const window={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../src/meta-systems.js"),"utf8"),{window,Date});
const meta=window.MoneyQuestMeta;
const player=()=>({profile:{coins:0,xp:0,level:1},inventory:{coupons:0,clues:0},keys:{shop:false,forest:false},exploration:{eventDay:"",eventsToday:0,visitedAreas:["island"],collectedCoins:[],openedChests:[]},buildings:{},miniGames:{},achievements:{}});

test("random events are limited to one roll per day",()=>{
  const state=player();
  assert.equal(meta.rollEvent(state,"2026-12-13",.1,.1).id,"red-envelope");
  assert.equal(meta.rollEvent(state,"2026-12-13",0,.5),null);
  assert.equal(meta.rollEvent(state,"2026-12-14",.9,.5),null);
  assert.equal(state.exploration.eventsToday,2);
});

test("events reward useful items and never force a random loss",()=>{
  const state=player();
  const event=meta.rollEvent(state,"day-1",.2,.3);
  assert.equal(event.id,"shop-sale");
  assert.equal(meta.resolveEvent(state,event.id,"take-coupon").ok,true);
  assert.equal(state.inventory.coupons,1);
  const expense=meta.rollEvent(state,"day-2",.2,.9);
  assert.equal(expense.id,"small-expense");
  assert.equal(meta.resolveEvent(state,expense.id,"repair").ok,false);
  assert.equal(state.profile.coins,0);
  assert.equal(meta.resolveEvent(state,expense.id,"ask").ok,true);
});

test("repair expense charges the stated cost without inventing a coupon reward",()=>{
  const state=player();state.profile.coins=8;
  const expense=meta.rollEvent(state,"day-3",.2,.9);
  const result=meta.resolveEvent(state,expense.id,"repair");
  assert.equal(result.ok,true);assert.equal(state.profile.coins,3);assert.equal(state.inventory.coupons,0);
  assert.match(result.reward,/支付 5/);
});

test("castle requires both keys and five correct answers, saves progress, then opens once",()=>{
  const state=player();
  state.bestScores={shop:75,forest:80};
  assert.equal(meta.answerCastle(state,"40").ok,false);
  state.keys.shop=true;state.keys.forest=true;
  assert.equal(meta.answerCastle(state,"60").ok,false);
  assert.equal(state.exploration.castleProgress||0,0);
  assert.equal(meta.answerCastle(state,"40").stage,1);
  assert.equal(meta.answerCastle(state,"200").stage,2);
  assert.equal(meta.answerCastle(state,"all-in").ok,false);
  assert.equal(meta.answerCastle(state,"12").stage,3);
  assert.equal(meta.answerCastle(state,"50").stage,4);
  const opened=meta.answerCastle(state,"safe");
  assert.equal(opened.solved,true);assert.equal(state.exploration.castleProgress,5);
  assert.deepEqual(state.exploration.openedChests,["final-treasure"]);
  assert.equal(meta.answerCastle(state,"safe").solved,true);
  assert.deepEqual(state.exploration.openedChests,["final-treasure"]);
  assert.deepEqual(state.bestScores,{shop:75,forest:80});
});

test("achievement rewards are one-time and evaluate saved milestones",()=>{
  const state=player();state.keys.shop=true;
  const gained=meta.updateAchievements(state);
  assert.ok(gained.some(item=>item.id==="shopping-graduate"));
  assert.equal(state.profile.coins,10);
  assert.equal(meta.updateAchievements(state).length,0);
  state.buildings.house={level:1};
  assert.ok(meta.updateAchievements(state).some(item=>item.id==="town-builder"));
});

test("rating considers score, accuracy, completion and speed",()=>{
  assert.equal(meta.rating(100,1,1,true).grade,"S");
  assert.equal(meta.rating(100,0,0,false).grade,"C");
  assert.equal(meta.rating(75,.8,.5,true).grade,"B");
});
