const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const test=require("node:test");
const assert=require("node:assert/strict");
const window={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../src/minigames.js"),"utf8"),{window,Date});
const games=window.MoneyQuestMinigames;

test("building gates unlock the matching minigames",()=>{
  const state={buildings:{}};
  assert.equal(games.lockedReason(state,games.definitions.find(g=>g.id==="coin-rush")),"");
  assert.match(games.lockedReason(state,games.definitions.find(g=>g.id==="budget-split")),/小鎮銀行/);
  state.buildings={shop:{level:1},park:{level:1}};
  assert.equal(games.lockedReason(state,games.definitions.find(g=>g.id==="deal-dash")),"");
});

test("coin rush uses grid movement, bounds, collection and score",()=>{
  const run=games.begin("coin-rush",100);
  for(let x=0;x<8;x++)games.moveCoin(run,1,0);
  assert.equal(run.player.x,7);
  for(let y=0;y<3;y++)games.moveCoin(run,0,1);
  assert.equal(run.player.y,7);
  assert.equal(games.evaluate(run),20);
  games.finishByTime(run);
  assert.equal(run.timeLeft,0);assert.equal(run.complete,true);
});

test("treasure puzzle teaches a wrong response and scores the correct change",()=>{
  const wrong=games.begin("chest-puzzle");
  assert.equal(games.answerPuzzle(wrong,30).correct,false);
  assert.match(wrong.feedback,/32/);
  const good=games.begin("chest-puzzle");
  assert.equal(games.answerPuzzle(good,"32").correct,true);
  assert.equal(games.evaluate(good),100);
});

test("price matching permits correcting a wrong drag, then completes",()=>{
  const run=games.begin("price-match");
  assert.equal(games.matchPrice(run,"bread",35).correct,false);
  assert.equal(games.matchPrice(run,"bread",20).correct,true);
  for(const item of games.priceItems.filter(item=>item.id!=="bread"))games.matchPrice(run,item.id,item.price);
  assert.equal(run.complete,true);assert.equal(games.evaluate(run),100);
});

test("budget game rejects incomplete sums and grades sensible allocation",()=>{
  const run=games.begin("budget-split");
  for(const [key,value] of Object.entries({food:200,living:100,fun:50,save:150}))games.setBudget(run,key,value);
  assert.equal(games.submitBudget(run).ok,true);
  assert.equal(games.evaluate(run),100);
  const invalid=games.begin("budget-split");
  assert.equal(games.submitBudget(invalid).ok,false);
});

test("deal dash advances through timed price-comparison questions",()=>{
  const run=games.begin("deal-dash");
  games.deals.forEach(deal=>games.answerDeal(run,deal.correct));
  assert.equal(run.complete,true);assert.equal(run.correct,5);assert.equal(games.evaluate(run),100);
  const timed=games.begin("deal-dash");games.finishByTime(timed);assert.equal(games.evaluate(timed),0);
});
