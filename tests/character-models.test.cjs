const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

test('shared mascot builds visible, animated low-poly player and role-specific NPC meshes',async()=>{
  const THREE=await import('../src/vendor/three/three.module.js');
  const context={window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/character-models.js'),'utf8'),context);
  const models=context.window.MoneyQuestCharacterModels;
  assert.equal(typeof models.createPlayer,'function');
  assert.equal(typeof models.createNpc,'function');

  const player=models.createPlayer(THREE,{color:'#82b9d3',look:'farmer',equipped:{bag:true,hat:true}});
  assert.equal(player.name,'MoneyMonster_Rig');
  assert.ok(player.getObjectByName('coin-slot'));
  assert.ok(player.getObjectByName('coin-slot-rivet'));
  assert.ok(player.getObjectByName('adventure-backpack'));
  assert.ok(player.getObjectByName('piggy-bank-coin-emblem'));
  assert.ok(player.getObjectByName('backpack-handle'));
  assert.ok(player.getObjectByName('backpack-flap'));
  assert.ok(player.getObjectByName('backpack-buckle'));
  assert.ok(player.getObjectByName('backpack-side-pocket'));
  assert.ok(player.getObjectByName('tail-coin-tip'));
  assert.ok(player.getObjectByName('coin-ear'));
  assert.ok(player.getObjectByName('floppy-ear'));
  assert.ok(player.getObjectByName('inner-ear'));
  assert.ok(player.getObjectByName('nose-freckle'));
  assert.ok(player.getObjectByName('shoe-sole'));
  assert.ok(player.getObjectByName('shoe-toe-highlight'));
  assert.equal(player.userData.arms.length,2);
  assert.equal(player.userData.legs.length,2);
  assert.equal(typeof player.userData.animate,'function');
  assert.equal(typeof player.userData.setMood,'function');
  player.userData.setMood('excited');
  assert.equal(player.getObjectByName('smile').visible,true);
  player.userData.setMood('worried');
  assert.equal(player.getObjectByName('smile').visible,false);
  assert.equal(player.getObjectByName('worried-mouth').visible,true);
  player.userData.animate(true,.7,100);
  assert.ok(player.position.y>=0);

  const dressed=models.createPlayer(THREE,{look:'classic',equipped:{hat:'cap',top:'scarf',bag:'leaf-pack'}});
  assert.ok(dressed.getObjectByName('outfit-hat'));
  assert.ok(dressed.getObjectByName('rainbow-scarf'));
  assert.ok(dressed.getObjectByName('leaf-pack-leaf'));
  const raincoat=models.createPlayer(THREE,{equipped:{top:'raincoat'}});
  assert.ok(raincoat.getObjectByName('raincoat-front'));
  assert.ok(raincoat.getObjectByName('raincoat-hood'));

  for(const role of ['shopkeeper','banker','guardian','architect','treasurekeeper','marketfairy']){
    const npc=models.createNpc(THREE,role);
    assert.equal(npc.name,`NPC_${role}`);
    assert.ok(npc.children.length>=10,`${role} should have a distinct assembled 3D silhouette`);
    assert.equal(typeof npc.userData.animate,'function');
  }
  assert.ok(models.createNpc(THREE,'shopkeeper').getObjectByName('produce-crate'));
  assert.ok(models.createNpc(THREE,'banker').getObjectByName('banker-piggy-bank'));
  assert.ok(models.createNpc(THREE,'guardian').getObjectByName('sloth-leaf-cloak'));
  assert.ok(models.createNpc(THREE,'architect').getObjectByName('builder-hammer'));
  assert.ok(models.createNpc(THREE,'treasurekeeper').getObjectByName('dragon-treasure-key'));
});
