const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../src/story-system.js'),'utf8');
function api(){const window={};vm.runInNewContext(source,{window});return window.MoneyQuestStory;}
function state(){return {story:{},profile:{coins:100},keys:{shop:false,forest:false},kingdom:{completedTasks:[],savings:0,savingsGoal:100},buildings:{},exploration:{castleSolved:false}};}

test('main story includes the prologue, five chapters, and the wealth-heart finale',()=>{
  const story=api();
  assert.equal(story.CHAPTERS.length,7);
  assert.deepEqual(Array.from(story.CHAPTERS,chapter=>chapter.id),['prologue','shop','bank','farm','builder','castle','heart']);
  for(const phrase of ['咪咪','歐爺','慢慢','木木','星星','財富之心'])
    assert.ok(story.CHAPTERS.some(chapter=>chapter.story.includes(phrase)),`story should include ${phrase}`);
});

test('chapter progression grants each seal from saved gameplay milestones only once',()=>{
  const story=api(),player=state();
  assert.equal(story.refresh(player).chapter.id,'prologue');
  player.kingdom.completedTasks.push('2026-12-15:courier');
  assert.deepEqual(story.refresh(player).newlyEarned.map(seal=>seal.id).join(','),'earn');
  player.keys.shop=true;assert.deepEqual(story.refresh(player).newlyEarned.map(seal=>seal.id).join(','),'consume');
  player.kingdom.savings=100;assert.deepEqual(story.refresh(player).newlyEarned.map(seal=>seal.id).join(','),'save');
  player.kingdom.completedTasks.push('2026-12-15:farmer');assert.deepEqual(story.refresh(player).newlyEarned.map(seal=>seal.id).join(','),'resource');
  player.buildings.house={level:1};assert.deepEqual(story.refresh(player).newlyEarned.map(seal=>seal.id).join(','),'plan');
  assert.equal(story.refresh(player).allSeals,true);
  assert.equal(story.refresh(player).newlyEarned.length,0);
});

test('community garden donation checks funds and cannot be claimed twice',()=>{
  const story=api(),player=state();
  player.profile.coins=10;assert.equal(story.donate(player).ok,false);
  player.profile.coins=30;assert.equal(story.donate(player).ok,true);
  assert.equal(player.profile.coins,10);
  assert.equal(story.donate(player).ok,false);
});

test('heart restoration requires both completed castle and five earned seals',()=>{
  const story=api(),player=state();
  player.story.seals=['earn','consume','save','resource','plan'];
  assert.equal(story.restoreHeart(player).ok,false);
  player.exploration.castleSolved=true;
  assert.equal(story.restoreHeart(player).ok,true);
  assert.equal(player.kingdom.equipped.bag,'gold-pack');
  assert.ok(player.kingdom.ownedOutfits.includes('gold-pack'));
  assert.equal(story.restoreHeart(player).already,true);
});

