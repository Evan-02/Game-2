const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=(name)=>fs.readFileSync(path.join(root,name),'utf8');

test('static page loads all runtime modules in dependency order',()=>{
  const html=read('index.html');
  const scripts=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]);
  for(const src of scripts)assert.ok(fs.existsSync(path.join(root,src)),`missing script ${src}`);
  assert.ok(scripts.indexOf('src/storage.js')<scripts.indexOf('src/game.js'));
  assert.ok(scripts.indexOf('src/kingdom-system.js')<scripts.indexOf('src/game.js'));
  assert.ok(scripts.indexOf('src/meta-systems.js')<scripts.indexOf('src/game.js'));
  assert.equal(scripts.includes('src/world3d.js'),false,'the 2D Canvas renderer must not be a game fallback');
  assert.ok(scripts.indexOf('src/glb-loader.js')<scripts.indexOf('src/three-world.js'));
  assert.ok(scripts.indexOf('src/character-models.js')<scripts.indexOf('src/character-preview.js'));
  assert.ok(scripts.indexOf('src/character-preview.js')<scripts.indexOf('src/game.js'));
  assert.ok(scripts.indexOf('src/three-world.js')<scripts.indexOf('src/game.js'));
  assert.ok(fs.existsSync(path.join(root,'src/vendor/three/three.module.js')));
  assert.ok(fs.existsSync(path.join(root,'src/vendor/three/three.core.js')));
  assert.ok(fs.existsSync(path.join(root,'src/vendor/three/LICENSE')));
  assert.match(read('src/three-world.js'),/import\("\.\/vendor\/three\/three\.module\.js"\)/);
  assert.match(read('src/game.js'),/\.catch\(\(error\) => \{/);
  assert.match(read('src/game.js'),/if \(action === "start"\).*setScreen\(saved\.player\.created \? "world" : "character"\)/);
  const creator=read('src/game.js').split('function renderCharacter()')[1].split('function updateCharacterPreview()')[0];
  assert.match(creator,/name="character-gender"/);assert.match(creator,/name="character-look"/);assert.match(creator,/name="character-color"/);
  assert.match(read('src/game.js'),/action === "customize-character"/);
  assert.match(read('src/game.js'),/id="monster-preview-3d"/);
  assert.match(read('src/game.js'),/MoneyQuestCharacterPreview\?\.mount/);
  assert.match(read('src/game.js'),/dialog\.closest\("\.world-frame"\)\?\.classList\.add\("world-talk-mode"\)/);
  assert.match(read('src/game.js'),/setPaused\(true\)/);
  assert.match(read('src/game.js'),/function closeNpcDialog\(\)/);
  assert.match(read('src/game.js'),/id="world-minimap" width="300" height="300"/);
  assert.match(read('src/game.js'),/data-action="toggle-map" aria-expanded="false"/);
  assert.match(read('src/game.js'),/action === "toggle-map"/);
  assert.match(read('src/game.js'),/event\.key\.toLowerCase\(\)==="m"/);
  assert.match(read('src/game.js'),/setMapOpen\(false\)/);
  assert.match(read('src/game.js'),/function renderShop\(\)/);
  assert.match(read('src/game.js'),/shopRun\.budgetChoice \|\| document\.getElementById\("budget-answer"\)/);
  assert.match(read('src/game.js'),/moneyQuestRunDraftV1/);
  assert.match(read('src/game.js'),/未完成的任務會自動保存/);
  assert.match(read('src/game.js'),/第 1 步 · 分配金幣/);
  assert.match(read('src/game.js'),/第 2 步 · 理財小測驗/);
  assert.match(read('src/game.js'),/forestStep===2/);
  assert.match(read('src/game.js'),/shop-stepper/);
  assert.match(read('src/game.js'),/第 1 步 · 選上學用品/);
  assert.match(read('src/game.js'),/第 2 步 · 結帳前算一算/);
  assert.match(read('src/game.js'),/第 3 步 · 需要還是想要/);
  assert.match(read('styles.css'),/\.shop-stepper/);
  assert.doesNotMatch(read('src/game.js'),/style="--swatch:/);
  for(const swatch of ['sun','berry','forest','sky','star'])assert.ok(read('src/game.js').includes(`"${swatch}"`),`creator swatch missing: ${swatch}`);
  for(const swatch of ['sun','berry','forest','sky','star'])assert.ok(read('styles.css').includes(`.swatch-${swatch} span`),`creator swatch color CSS missing: ${swatch}`);
  for(const placeIcon of ['🛍️','🍳','🌾','♻️','🏦','🌱','🌲','🏗️','🎁','🏰'])assert.ok(read('src/three-world.js').includes(placeIcon),`map landmark icon missing: ${placeIcon}`);
  assert.match(read('src/game.js'),/world-tutorial/);
  assert.match(read('src/game.js'),/class="tutorial-close" data-action="dismiss-tutorial"/);
  assert.match(read('src/game.js'),/action === "dismiss-tutorial"/);
  assert.match(read('src/storage.js'),/tutorialComplete/);
  assert.match(read('styles.css'),/\.minimap-orb\{[^}]*border-radius:50%/);
  assert.match(read('styles.css'),/\.playing-world \.world-dialog:not\(\[hidden\]\)\{position:absolute/);
  const preview=read('src/character-preview.js');
  for(const feature of ['WebGLRenderer','MoneyQuestCharacterModels.createPlayer','pointermove'])assert.ok(preview.includes(feature),`3D character preview missing: ${feature}`);
  assert.match(preview,/PerspectiveCamera\(27,1/);
  const models=read('src/character-models.js');
  for(const feature of ['createPlayer','createNpc','coin-slot','adventure-backpack','shopkeeper','banker','guardian','architect','treasurekeeper','setMood','userData.animate'])assert.ok(models.includes(feature),`shared 3D character model missing: ${feature}`);
  const world=read('src/three-world.js');
  for(const feature of ['WebGLRenderer','PerspectiveCamera','CapsuleGeometry','pointermove','data-move','onChest','onZone','collides','openedChests','target&&!paused','assets/models/shopping_village.glb','assets/models/finance_forest.glb','assets/models/adventure_island.glb','assets/models/treasure_open.glb','assets/models/money_quest_characters.glb','Treasurekeeper_CrystalDragon','MoneyMonster_Backpack','MQ_RuntimeOutfitHat','CanvasTexture','智慧商店村','積木建造區','環保回收站','神秘寶箱區','河谷寶石工坊','n.mesh.position.y=.018','recyclingStation(','function kitchen(','"kitchen"','"recycle"','"bank"','boundedWorld','MoneyQuestCharacterModels','function castle(','function lantern(','function flowers(','camera.position.lerp(desired'])assert.ok(world.includes(feature),`3D feature missing: ${feature}`);
  assert.doesNotMatch(world,/MoneyMonster_(?:Body|Head)Fuzz/);
  assert.match(world,/const BUILDING_ROOFS\s*=\s*\{\s*shop:0x[0-9a-f]+,\s*bank:0x[0-9a-f]+\s*\}/i);
  assert.doesNotMatch(world,/\bCOLORS\./);
  assert.match(read('src/game.js'),/webgl-error-detail/);
  assert.match(read('styles.css'),/\.webgl-start-notice\s*\{/);
  assert.match(read('src/glb-loader.js'),/class|function buildScene/);
  assert.match(read('src/game.js'),/world-webgl-error/);
  assert.doesNotMatch(read('src/game.js'),/MoneyQuestWorld/);
  const summary=read('src/game.js').split('function renderSummary()')[1].split('function renderCastle()')[0];
  assert.ok(summary.indexOf('const completed')<summary.indexOf('const rating'), 'summary rating must use initialized completion state');
});

test('screen actions have live handlers for expansion systems and gated castle',()=>{
  const game=read('src/game.js');
  for(const action of ['world-navigate','inventory','event-choice','use-clue','toggle-coupon','castle-answer','show-summary','start-job','claim-rent','buy-house-part','shop-step-next','shop-step-prev','forest-step-next','forest-step-prev','story-log','continue-story'])
    assert.match(game,new RegExp(`action === "${action}"`),`${action} must have a click handler`);
  assert.match(game,/saved\.keys\.shop && saved\.keys\.forest/);
  assert.match(game,/answerCastle\(saved,button\.dataset\.value\)/);
  assert.match(game,/data-action="castle-answer"/);
  assert.match(game,/星星的五道試煉/);
  assert.match(game,/function renderStoryLog\(\)/);
  assert.match(game,/data-action="continue-story"/);
  assert.match(game,/story-chapter-list/);
  assert.match(read('src/meta-systems.js'),/final-treasure/);
  assert.match(game,/bestScores\.shop/);
  assert.match(game,/bestScores\.forest/);
  assert.doesNotMatch(game,/JOB_CHALLENGES|farmer-step|job-answer/);
  assert.match(game,/market-fairy-gift/);
  assert.match(read('src/kingdom-system.js'),/function claimRent/);
});

test('exploration HUD shows quest progress and updates collected-coin objectives',()=>{
  const game=read('src/game.js');
  assert.match(game,/id="quest-detail"/);
  assert.match(game,/id="quest-completed-count"/);
  assert.match(game,/function refreshWorldQuestHud\(\)/);
  assert.match(game,/refreshWorldQuestHud\(\);/);
  assert.match(game,/收集 3 枚金幣（\$\{Math\.min\(3,saved\.exploration\.collectedCoins\.length\)\} \/ 3）/);
});

test('quest log lists missions and routes the player back to their NPC',()=>{
  const game=read('src/game.js');
  assert.match(game,/function renderQuestLog\(\)/);
  assert.match(game,/function enterWorldZone\(area\)/);
  assert.match(game,/data-action="quest-navigate"/);
  assert.match(game,/if \(action === "quest-navigate"\)/);
  assert.match(game,/pendingWorldNavigation/);
  assert.match(game,/action === "quest-log"/);
});

test('NPC dialogue uses a centered RPG speaker card and keeps an accessible close action',()=>{
  const game=read('src/game.js'),styles=read('styles.css');
  assert.match(game,/id="npc-dialog" role="dialog" aria-labelledby="npc-dialog-speaker"/);
  assert.match(game,/class="dialog-speaker"/);
  assert.match(game,/正在說話/);
  assert.match(game,/data-action="close-dialog" aria-label="關閉對話"/);
  assert.match(game,/按 Esc 或 × 關閉對話/);
  assert.match(styles,/\.playing-world #npc-dialog:not\(\[hidden\]\).*left:50%/);
  assert.match(styles,/@media\(max-width:760px\).*#npc-dialog:not\(\[hidden\]\)/);
});

test('interaction prompt only appears near NPCs, collectibles, gates, and named area entrances',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js'),styles=read('styles.css');
  assert.match(game,/id="world-interact" aria-hidden="true" hidden disabled/);
  assert.match(game,/action\.hidden = !item/);
  assert.match(world,/const WORLD_INTERACTABLES = \[/);
  assert.match(world,/d<entrance\.radius&&d<dist/);
  assert.match(world,/type:"coin"/);
  assert.match(world,/type:"gem"/);
  assert.match(world,/function collectCoinPickup/);
  assert.match(world,/function collectGemPickup/);
  assert.match(styles,/\.world-action-hud #world-interact\[hidden\]\{display:none!important\}/);
});

test('recycling HUD is reduced to progress and daily coin pickups are modeled and rate limited',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js'),storage=read('src/storage.js');
  assert.match(game,/class="world-quest-hud \$\{jobSession\?\.id==="recycle"\?"compact-recycle-task":""\}"/);
  assert.match(game,/尋找散落垃圾（\$\{Object\.keys\(jobSession\.collected\|\|\{\}\)\.length\} \/ \$\{K\.RECYCLABLES\.length\}）/);
  assert.match(game,/if\(jobSession\?\.id==="recycle"\)return/);
  assert.match(world,/function makeGoldCoin\(/);
  assert.match(world,/new THREE\.CylinderGeometry\(\.31,\.31,\.12,20\)/);
  assert.match(world,/function refreshDailyCoins\(/);
  assert.match(world,/claims\[data\.id\]!==today/);
  assert.match(game,/saved\.exploration\.coinClaims\[id\]=today/);
  assert.match(game,/這枚金幣明天會再次出現/);
  assert.match(storage,/coinClaims: \{\}/);
  assert.match(storage,/island-c\[1-9\]/);
});

test('wardrobe displays the currently equipped 3D avatar and refreshes it after purchase or equip',()=>{
  const game=read('src/game.js'),preview=read('src/character-preview.js'),styles=read('styles.css');
  assert.match(game,/id="wardrobe-preview-3d"/);
  assert.match(game,/equippedNames\[k\.equipped\.hat\]/);
  assert.match(game,/screen === "kingdom" && kingdomTab === "wardrobe"\) window\.MoneyQuestCharacterPreview\?\.mount/);
  assert.match(game,/action === "buy-outfit"/);
  assert.match(game,/action === "equip"/);
  assert.match(preview,/MoneyQuestCharacterModels\?\.createPlayer/);
  assert.match(styles,/\.wardrobe-preview/);
});

test('home screen is a game-style title menu with working continue, story, help, and reset controls',()=>{
  const game=read('src/game.js'),styles=read('styles.css');
  assert.match(game,/home-screen-active/);
  assert.match(game,/class="title-screen" aria-label="Money Quest 遊戲主選單"/);
  assert.match(game,/class="title-continue-button" data-action="start"/);
  assert.match(game,/class="title-menu-button" data-action="story-log"/);
  assert.match(game,/class="title-menu-button" data-action="toggle-help"/);
  assert.match(game,/class="title-reset-button" data-action="reset"/);
  assert.match(styles,/body\.home-screen-active \.app-shell/);
  assert.match(styles,/\.title-scene img/);
  assert.match(styles,/\.title-help-overlay/);
});

test('river workshop links pickup, ordered crafting, selling and persistent inventory',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js'),models=read('src/character-models.js');
  assert.match(game,/onGem: collectWorldGem/);assert.match(game,/function collectWorldGem\(/);
  assert.match(game,/data-action="start-jewelry"/);assert.match(game,/data-action="jewel-process"/);assert.match(game,/data-action="investment-trade" data-id="jewel-/);
  assert.match(game,/💎 河谷工坊/);assert.match(world,/const RIVER_GEMS =/);assert.match(world,/function buildRiverValley\(/);assert.match(world,/const river=\[\[14,-44\]/);assert.match(world,/function wasteProp\(/);
  assert.doesNotMatch(models,/cheek-blush/);assert.doesNotMatch(models,/0xffa8a0/);
});

test('shop shift and recycling use economic transactions and hands-on sorting',()=>{
  const game=read('src/game.js'),kingdom=read('src/kingdom-system.js');
  assert.match(game,/start-business/);
  assert.match(game,/id="business-price"/);
  assert.match(game,/data-action="business-offer"/);
  assert.match(game,/data-action="finish-business"/);
  assert.match(game,/function offerBusinessOrder\(\)/);
  assert.match(game,/data-action="recycle-bin"/);
  assert.match(game,/sortRecycleItem\(itemId,binId\)/);
  assert.match(game,/recycle-items/);
  assert.match(kingdom,/function offerShopPrice\(/);
  assert.match(kingdom,/function finishShopDay\(/);
  assert.match(kingdom,/function sortRecyclable\(/);
});

test('farm and kitchen provide action sequences backed by saved economy and crop timers',()=>{
  const game=read('src/game.js'),kingdom=read('src/kingdom-system.js'),storage=read('src/storage.js');
  assert.match(game,/\["farm","🌱 環保農田"\]/);
  assert.match(game,/data-action="garden-plant"/);assert.match(game,/data-action="garden-water"/);assert.match(game,/data-action="garden-harvest"/);
  assert.match(game,/add-cooking-ingredient/);assert.match(game,/begin-cooking-steps/);assert.match(game,/第 1 階段 · 備料與採購/);assert.match(game,/第 2 階段 · 食材入鍋/);assert.match(game,/第 3 階段 · 開門營業與逐客自訂定價/);assert.match(game,/NEED 必需食材/);assert.match(game,/WANT 想要/);assert.match(game,/data-id="investment/);assert.match(game,/data-id="farm/);assert.match(game,/begin-cooking/);assert.match(game,/cooking-step/);assert.match(game,/裝盤完成料理/);assert.match(game,/逐位自訂價格/);assert.match(game,/data-action="start-business"/);assert.match(game,/cooking-playfield/);assert.match(game,/kitchen-pan/);assert.ok(game.includes("var bowlItems=Object.entries(recipe.inputs)"));assert.ok(!game.includes("${bowlItems}"));assert.ok(game.includes("data-action=\"return-cooking\""));assert.ok(game.includes('if (action === "return-cooking") { kingdomTab="cooking"; return setScreen("kingdom"); }'));assert.match(kingdom,/purchaseMissing === false/);assert.match(kingdom,/客人覺得/);
  assert.match(kingdom,/function plantCrop/);assert.match(kingdom,/function waterCrop/);assert.match(kingdom,/function harvestCrop/);
  assert.match(storage,/gardenPlots/);
});

test('investment garden is reachable from the world and launches a safe hands-on risk simulation',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js'),storage=read('src/storage.js');
  assert.match(world,/area:"investment",x:-16,z:8,radius:3\.2,actionLabel:"體驗模擬投資"/);
  assert.match(world,/investment:"投資花園"/);
  assert.match(world,/\[-20,7,"📈"/);
  assert.match(game,/data-id="investment" title="自動前往投資花園">📈 投資花園/);
  assert.match(game,/if \(area === "investment"\) \{ kingdomTab="investment"/);
  assert.match(game,/function renderInvestmentGarden\(\)/);
  assert.match(game,/data-action="simulate-investment"/);
  assert.match(game,/不會改變你的遊戲錢包或存款/);
  assert.match(game,/Math\.random\(\)<\.5\?-1:1/);
  assert.match(storage,/"investment"\]/);
  assert.match(game,/data-action="world-navigate" data-id="investment"/);
  assert.match(world,/investment:\{x:-17,z:8\}/);
  assert.match(game,/k\.investmentLog=\[\.\.\.\(k\.investmentLog\|\|\[\]\),entry\]\.slice\(-30\)/);
  assert.match(game,/最近的練習紀錄/);
});

test('all map destinations route automatically and the recycling forecourt has a courier station',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js');
  for(const id of ['shop','kitchen','farm','recycle','bank','investment','forest','jewelry','town','island-cache-1','castle','courier-workstation'])
    assert.match(game,new RegExp(`data-action="world-navigate" data-id="${id}"`),`map destination missing: ${id}`);
  assert.ok(world.includes('if(job?.id==="courier"&&job.selected!=null)'),"active courier routes directly to its parcel");
  assert.ok(world.includes('targetName={shop:"智慧商店",farm:"環保農田",kitchen:"料理小屋"}[id]'),"courier map targets match each delivery stop");
  for(const id of ['shop','kitchen','farm','recycle','bank','investment','forest','jewelry','town','castle'])
    assert.ok(world.includes(`${id}:{x:`),`navigation target missing: ${id}`);
  assert.ok(world.includes('"courier-workstation":{x:'));
  assert.ok(world.includes('"island-cache-1":{x:'));
  assert.match(world,/area:"courier-workstation",x:-24,z:23/);
  assert.match(world,/function courierWorkstation\(x,z\)/);
  assert.match(world,/courierWorkstation\(-24,23\)/);
  assert.match(game,/if \(area === "courier-workstation"\) \{ kingdomTab="work-courier"/);
  assert.match(game,/if \(area === "recycle"\)[\s\S]*?kingdomTab="work-recycle"/);
  assert.match(game,/if\(app\.querySelector\("\.world-frame"\)\?\.classList\.contains\("map-open"\)\)setMapOpen\(false\)/);
});

test('map auto-navigation plans routes around obstacles and work tasks belong to separate stations',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js');
  assert.match(world,/function findNavigationPath\(destination\)/);
  assert.match(world,/const directions=\[\[-1,0\],\[1,0\],\[0,-1\],\[0,1\],\[-1,-1\],\[1,-1\],\[-1,1\],\[1,1\]\]/);
  assert.match(world,/function navigationBlocked\(x,z\)/);
  assert.match(world,/routePath\[routeIndex\]/);
  assert.match(world,/if\(target&&collides\(nx,nz\)\)[\s\S]*?setNavigationTarget\(destination\)/);
  assert.match(game,/function renderWorkStation\(id,k\)/);
  assert.match(game,/tab === "work-recycle"\) body=renderWorkStation\("recycle",k\)/);
  assert.match(game,/tab === "work-courier"\) body=renderWorkStation\("courier",k\)/);
  assert.match(game,/data-action="work-route" data-id="\$\{id\}"/);
  assert.match(game,/kingdomTab!==stationTab/);
});

test('third-person camera smoothly turns behind movement and obstacle routes keep working',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js');
  assert.match(world,/cameraYaw = 0, movementYaw = 0, movementBasisActive = false/);
  assert.match(world,/const desiredYaw=Math\.atan2\(-moveX,-moveZ\),cameraTurn=/);
  assert.match(world,/cameraYaw\+=cameraTurn\*\(1-Math\.exp\(-dt\*5\)\)/);
  assert.match(world,/const controlYaw=movementBasisActive\?movementYaw:cameraYaw/);
  assert.match(world,/navVector=\{x:dx\/waypointDistance,z:dz\/waypointDistance\}/);
  assert.match(world,/function beginMovementBasis\(\)/);assert.match(world,/function releaseMovement\(key\)/);
  assert.doesNotMatch(world,/data-camera|pointerDown|pointerUp|if\(k==="q"\)|if\(k==="r"\)/);
  assert.doesNotMatch(game,/data-camera|滑鼠拖曳/);
  assert.match(game,/角色轉向時相機會平滑跟上/);
});
test('claiming the market fairy gift closes the dialogue and releases the world pause',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js');
  assert.match(game,/找到隱藏市場精靈！[\s\S]*?closeNpcDialog\(\);/);
  assert.match(game,/function closeNpcDialog\(\).*setPaused\(false\)/);
  assert.match(world,/function setPaused\(value\)\{paused=Boolean\(value\);if\(paused\)\{held\.clear\(\);movementBasisActive=false;jumpVelocity=0;\}\}/);
});

test('investment garden has one daily market for produce, meals, gems, and jewelry',()=>{
  const game=read('src/game.js'),kingdom=read('src/kingdom-system.js');
  assert.match(game,/📈 投資花園・每日市場/);
  assert.match(game,/function renderInvestmentMarket\(\)/);
  assert.match(game,/農產、料理、寶石與首飾/);
  assert.match(game,/data-action="investment-trade"/);
  assert.match(game,/比昨天\$\{trendText\}/);
  assert.match(game,/market-trend-legend/);
  assert.match(read('styles.css'),/\.market-trend\.trend-up/);
  assert.match(kingdom,/function investmentMarket\(/);
  assert.match(kingdom,/kind:"produce"/);assert.match(kingdom,/kind:"food"/);
  assert.match(kingdom,/kind:"gem"/);assert.match(kingdom,/kind:"jewelry-stock"/);
  assert.match(kingdom,/kind:"jewelry"/);assert.match(kingdom,/function tradeInvestmentItem\(/);
});

test('recycling and courier are world exploration jobs with collectible litter and red parcel crates',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js');
  assert.match(game,/phase:"collect"/);assert.match(game,/垃圾都找齊了/);
  assert.match(game,/phase!=="sort"/);assert.match(game,/phase==="return"/);assert.match(game,/phase==="collect"/);
  assert.match(game,/function interactWithJobProp\(/);assert.match(game,/按 E 撿起/);
  assert.match(game,/紅色寄貨箱取貨/);assert.match(game,/送達/);
  assert.match(world,/function setJobActivity\(/);assert.match(world,/recycle-pickup/);
  assert.match(world,/courier-pickup/);assert.match(world,/courier-stop/);assert.ok(world.includes('if(job?.id==="courier"&&job.selected!=null){const stop=jobProps.find(prop=>prop.data.type==="courier-stop"'),"active delivery boxes override overlapping entrances");assert.ok(world.includes('job.selected==null?jobProps.find(prop=>prop.data.type==="courier-pickup")?.data'),"pickup hint shares the physical crate coordinates");
  assert.match(world,/0xb54e48/);assert.match(world,/const litter=/);
  assert.match(world,/const selectedStop=job\.id===\"courier\"/);assert.match(world,/📮/);
  assert.match(game,/📮 工作地點/);
  assert.match(world,/function addRecycleBeacon\(/);
  assert.match(world,/function updateCourierTrail\(/);
  assert.match(world,/parcelCrate\(-24,25\.2,"快遞工作站"/);
  assert.match(world,/const route=findNavigationPath\(stop\.data\)/);
  assert.match(world,/沿著地面的紅色箭頭/);
  assert.match(world,/最近的垃圾：/);
  assert.match(world,/function directionName\(/);
  assert.doesNotMatch(game,/data-id="farmer"|小小農夫/);
  assert.doesNotMatch(read('src/kingdom-system.js'),/farmer:\s*\{/);
});

test('exploration shows keyboard and touch controls for sprint and jump',()=>{
  const game=read('src/game.js'),world=read('src/three-world.js');
  assert.match(game,/data-action="world-jump"/);assert.match(game,/data-action="world-sprint"/);
  assert.match(game,/Shift 跑 · Space 跳/);assert.match(world,/jump:\(\)=>\{if\(jumpHeight<=\.02\)jumpVelocity=7\.1;/);
  assert.match(world,/setSprinting:value=>\{sprinting=Boolean\(value\);\}/);
});

test('third-person spawn faces away from the camera and toward the village',()=>{
  const world=read('src/three-world.js');
  assert.match(world,/avatar=makeCharacter\(player\.x,player\.z,0xf4bd45,true,state\);avatar\.rotation\.y=Math\.PI/);
});

test('all page-local image references exist for Pages deployment',()=>{
  const files=['index.html','src/game.js'];
  const refs=new Set();
  for(const file of files){
    const contents=read(file);
    for(const match of contents.matchAll(/(?:src|href)="(assets\/[^"]+)"/g))refs.add(match[1]);
  }
  assert.ok(refs.size>0);
  for(const ref of refs)assert.ok(fs.existsSync(path.join(root,ref)),`missing asset ${ref}`);
});

