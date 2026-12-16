(function () {
  const KEY = "money-quest-save-v1";
  const SOUND_KEY = "money-quest-sound-muted-v1";
  const intInRange = (value, fallback = 0, max = 1000000) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(max, Math.floor(number))) : fallback;
  };
  const safeScore = (value) => value == null ? null : intInRange(value, 0, 100);
  const fresh = () => ({
    version: 2,
    story: { chapter: "prologue", seals: [], farmRestored: false, shared: false, heartRestored: false, prologueRewardClaimed: false },
    keys: { shop: false, forest: false },
    bestScores: { shop: null, forest: null },
    attempts: { shop: 0, forest: 0 },
    accuracy: { shop: { correct: 0, total: 10 }, forest: { correct: 0, total: 3 } },
    profile: { coins: 0, xp: 0, level: 1 },
    inventory: { coupons: 0, clues: 0 },
    npcMemory: {},
    quests: {},
    buildings: {},
    rewards: { shopCoins: false, forestCoins: false },
    miniGames: {},
    achievements: {},
    player: { created: false, name: "小金", color: "#f4bd45", gender: "unspecified", look: "explorer" },
    kingdom: { character: { name: "小金", color: "#f4bd45" }, inventory: { carrot: 0, berry: 0, grain: 0, meal: 0, soup: 0, tart: 0 }, inventoryCost: { carrot: 0, berry: 0, grain: 0, meal: 0, soup: 0, tart: 0 }, gardenPlots: [null, null, null], investmentLog: [], materials: { wood: 0, stone: 0 }, placedObjects: [], roomDecor: [], gemstones: { amethyst: 0, sapphire: 0, emerald: 0 }, gemstoneCost: { amethyst: 0, sapphire: 0, emerald: 0 }, jewelry: [], savings: 0, savingsGoal: 100, houseParts: [], housePartsPaid: 0, jobClaims: {}, completedTasks: [], ownedOutfits: [], equipped: { hat: "", top: "", bag: "" }, unlockedRegions: ["village", "farm"], marketDay: "", marketPrices: {}, lastRentDate: "", rentEarned: 0, business: { lastBusinessDay: "", bestProfit: 0, daysOperated: 0, ordersServed: 0, totalProfit: 0 }, lastMood: "happy" },
    exploration: { visitedAreas: ["island"], collectedCoins: [], coinClaims: {}, collectedGems: [], openedChests: [], castleProgress: 0, eventDay: "", eventsToday: 0, tutorialComplete: false }
  });

  function normalize(saved) {
    const defaults = fresh();
    saved = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    const accuracy = saved.accuracy && typeof saved.accuracy === "object" ? saved.accuracy : {};
    const profile = saved.profile && typeof saved.profile === "object" ? saved.profile : {};
    const inventory = saved.inventory && typeof saved.inventory === "object" ? saved.inventory : {};
    const playerSource = saved.player && typeof saved.player === "object" ? saved.player : {};
    const kingdomSource = saved.kingdom && typeof saved.kingdom === "object" ? saved.kingdom : {};
    const kingdomInventory = kingdomSource.inventory && typeof kingdomSource.inventory === "object" ? kingdomSource.inventory : {};
    const inventoryCostSource = kingdomSource.inventoryCost && typeof kingdomSource.inventoryCost === "object" ? kingdomSource.inventoryCost : {};
    const placedObjects = Array.isArray(kingdomSource.placedObjects) ? kingdomSource.placedObjects.slice(-24).flatMap(item => item && ["wood-block","stone-block","lantern","planter"].includes(item.type) && Number.isInteger(Number(item.x)) && Number.isInteger(Number(item.z)) && Number(item.x)>=16 && Number(item.x)<=30 && Number(item.z)>=11 && Number(item.z)<=25 ? [{type:item.type,x:Number(item.x),z:Number(item.z)}] : []) : [];
    const roomDecor = Array.isArray(kingdomSource.roomDecor) ? [...new Set(kingdomSource.roomDecor.filter(id=>["bed","lamp","rug","plant"].includes(id)))].slice(0,4) : [];
    const gardenPlots = Array.isArray(kingdomSource.gardenPlots) ? kingdomSource.gardenPlots.slice(0, 3).map(plot => plot && ["carrot", "berry", "grain"].includes(plot.cropId) ? { cropId: plot.cropId, plantedAt: intInRange(plot.plantedAt), readyAt: intInRange(plot.readyAt), watered: plot.watered === true } : null) : [null, null, null];
    while (gardenPlots.length < 3) gardenPlots.push(null);
    const investmentLog = Array.isArray(kingdomSource.investmentLog) ? kingdomSource.investmentLog.slice(-30).flatMap(entry => {
      const swings = { sunflower:10, orchard:25, crystal:40 };
      if (!entry || !swings[entry.plantId] || typeof entry.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.day)) return [];
      const change = Number(entry.change);
      return Number.isInteger(change) && Math.abs(change) <= swings[entry.plantId] && change !== 0 ? [{ day:entry.day, plantId:entry.plantId, change }] : [];
    }) : [];
    const allowedOutfits = ["cap", "scarf", "leaf-pack", "raincoat", "gold-pack"];
    const allowedRegions = ["village", "farm", "bank", "forest", "town", "castle"];
    const houseParts = Array.isArray(kingdomSource.houseParts) ? [...new Set(kingdomSource.houseParts.filter(id => ["foundation", "walls", "roof"].includes(id)))].slice(0,3) : [];
    const color = (value) => /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#f4bd45";
    const safeName = (value) => typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 16) || "小金" : "小金";
    const exploration = saved.exploration && typeof saved.exploration === "object" ? saved.exploration : {};
    const coins = Array.isArray(exploration.collectedCoins) ? exploration.collectedCoins.filter(id => /^island-c[1-9]$/.test(id)) : [];
    const coinClaimsSource = exploration.coinClaims && typeof exploration.coinClaims === "object" && !Array.isArray(exploration.coinClaims) ? exploration.coinClaims : {};
    const coinClaims = Object.fromEntries(Object.entries(coinClaimsSource).filter(([id,date]) => /^island-c[1-9]$/.test(id) && typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)).slice(-9));
    if (!Object.hasOwn(exploration,"coinClaims")) {
      const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
      coins.forEach(id=>{coinClaims[id]=today;});
    }
    const areas = Array.isArray(exploration.visitedAreas) ? exploration.visitedAreas.filter(id => ["island", "shop", "forest", "town", "home", "castle", "jewelry", "investment"].includes(id)) : defaults.exploration.visitedAreas;
    const xp = intInRange(profile.xp);
    const businessSource = kingdomSource.business && typeof kingdomSource.business === "object" ? kingdomSource.business : {};
    const gemstonesSource = kingdomSource.gemstones && typeof kingdomSource.gemstones === "object" ? kingdomSource.gemstones : {};
    const gemstoneCostSource = kingdomSource.gemstoneCost && typeof kingdomSource.gemstoneCost === "object" ? kingdomSource.gemstoneCost : {};
    const jewelrySource = Array.isArray(kingdomSource.jewelry) ? kingdomSource.jewelry : [];
    const jewelry = jewelrySource.slice(-30).flatMap(item => {
      if (!item || !["amethyst", "sapphire", "emerald"].includes(item.gemId) || !["ring", "pendant", "bracelet"].includes(item.designId) || typeof item.id !== "string" || !/^j-[a-z0-9-]{1,48}$/.test(item.id)) return [];
      return [{ id:item.id, gemId:item.gemId, designId:item.designId, quality:intInRange(item.quality,1,3), salePrice:intInRange(item.salePrice,1,300), marketBase:intInRange(item.marketBase,item.salePrice,300), gemCost:intInRange(item.gemCost,0,999999), purchaseCost:intInRange(item.purchaseCost,0,999999), settingCost:intInRange(item.settingCost,0,100) }];
    });
    const collectedGems = Array.isArray(exploration.collectedGems) ? [...new Set(exploration.collectedGems.filter(id => /^river-gem-(amethyst|sapphire|emerald)$/.test(id)))].slice(0,3) : [];
    const signedInRange = (value) => { const number=Number(value);return Number.isFinite(number)?Math.max(-1000000,Math.min(1000000,Math.trunc(number))):0; };
    const npcSource = saved.npcMemory && typeof saved.npcMemory === "object" ? saved.npcMemory : {};
    const npcMemory = {};
    ["shopkeeper", "banker", "guardian", "architect", "treasurekeeper", "marketfairy"].forEach(id => {
      const memory = npcSource[id];
      if (!memory || typeof memory !== "object" || Array.isArray(memory)) return;
      const choices = Array.isArray(memory.choices) ? memory.choices.filter(choice => choice && typeof choice.id === "string" && /^[a-z-]{1,40}$/.test(choice.id)).slice(-20).map(choice => ({ id: choice.id, at: intInRange(choice.at) })) : [];
      npcMemory[id] = { ...memory, met: Boolean(memory.met), interactions: intInRange(memory.interactions), choices, lastChoice: typeof memory.lastChoice === "string" && /^[a-z-]{1,40}$/.test(memory.lastChoice) ? memory.lastChoice : "", questComplete: Boolean(memory.questComplete) };
    });
    return {
      ...defaults,
      ...saved,
      version: 2,
      story: (() => { const source=saved.story&&typeof saved.story==="object"?saved.story:{}; const ids=["earn","consume","save","resource","plan"]; return { chapter:["prologue","shop","bank","farm","builder","castle","heart"].includes(source.chapter)?source.chapter:"prologue", seals:Array.isArray(source.seals)?[...new Set(source.seals.filter(id=>ids.includes(id)))]:[], farmRestored:source.farmRestored===true, shared:source.shared===true, heartRestored:source.heartRestored===true, prologueRewardClaimed:source.prologueRewardClaimed===true }; })(),
      keys: { shop: saved.keys?.shop === true, forest: saved.keys?.forest === true },
      bestScores: { shop: safeScore(saved.bestScores?.shop), forest: safeScore(saved.bestScores?.forest) },
      attempts: { shop: intInRange(saved.attempts?.shop), forest: intInRange(saved.attempts?.forest) },
      accuracy: {
        shop: { correct: intInRange(accuracy.shop?.correct, 0, 10), total: 10 },
        forest: { correct: intInRange(accuracy.forest?.correct, 0, 3), total: 3 }
      },
      profile: { coins: intInRange(profile.coins), xp, level: Math.floor(xp / 100) + 1 },
      inventory: { coupons: intInRange(inventory.coupons, 0, 999), clues: intInRange(inventory.clues, 0, 999) },
      npcMemory,
      quests: { ...(saved.quests || {}) },
      buildings: { ...(saved.buildings || {}) },
      rewards: { ...defaults.rewards, ...(saved.rewards || {}) },
      miniGames: { ...(saved.miniGames || {}) },
      achievements: { ...(saved.achievements || {}) },
      player: { created: playerSource.created === true || Boolean(playerSource.name && saved.version === 2), name: safeName(playerSource.name), color: color(playerSource.color), gender: ["boy", "girl", "unspecified"].includes(playerSource.gender) ? playerSource.gender : "unspecified", look: ["explorer", "farmer", "classic"].includes(playerSource.look) ? playerSource.look : "explorer" },
      kingdom: {
        character: { name: safeName(kingdomSource.character?.name || playerSource.name), color: color(kingdomSource.character?.color || playerSource.color) },
        inventory: { carrot: intInRange(kingdomInventory.carrot, 0, 999), berry: intInRange(kingdomInventory.berry, 0, 999), grain: intInRange(kingdomInventory.grain, 0, 999), meal: intInRange(kingdomInventory.meal, 0, 999), soup: intInRange(kingdomInventory.soup, 0, 999), tart: intInRange(kingdomInventory.tart, 0, 999) },
        inventoryCost: { carrot:intInRange(inventoryCostSource.carrot,0,999999), berry:intInRange(inventoryCostSource.berry,0,999999), grain:intInRange(inventoryCostSource.grain,0,999999), soup:intInRange(inventoryCostSource.soup,0,999999), tart:intInRange(inventoryCostSource.tart,0,999999) },
        materials: { wood:intInRange(kingdomSource.materials?.wood,0,999), stone:intInRange(kingdomSource.materials?.stone,0,999) },
        placedObjects,
        roomDecor,
        gardenPlots,
        investmentLog,
        savings: intInRange(kingdomSource.savings), savingsGoal: Math.max(50, intInRange(kingdomSource.savingsGoal, 100, 100000)),
        lastRentDate: typeof kingdomSource.lastRentDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(kingdomSource.lastRentDate) ? kingdomSource.lastRentDate : "",
        rentEarned: intInRange(kingdomSource.rentEarned),
        houseParts,
        housePartsPaid: houseParts.reduce((sum,id)=>sum+({foundation:35,walls:40,roof:25}[id]),0),
        jobClaims: kingdomSource.jobClaims && typeof kingdomSource.jobClaims === "object" ? Object.fromEntries(Object.entries(kingdomSource.jobClaims).filter(([key,value]) => /^\d{4}-\d{2}-\d{2}:(recycle|courier|farmer)$/.test(key) && value === true).slice(-60)) : {},
        completedTasks: Array.isArray(kingdomSource.completedTasks) ? [...new Set(kingdomSource.completedTasks.filter(value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}:(recycle|courier|farmer)$/.test(value)))].slice(-100) : [],
        ownedOutfits: Array.isArray(kingdomSource.ownedOutfits) ? [...new Set(kingdomSource.ownedOutfits.filter(id => allowedOutfits.includes(id)))] : [],
        equipped: Object.fromEntries(["hat", "top", "bag"].map(slot => [slot, typeof kingdomSource.equipped?.[slot] === "string" && allowedOutfits.includes(kingdomSource.equipped[slot]) ? kingdomSource.equipped[slot] : ""])),
        unlockedRegions: Array.isArray(kingdomSource.unlockedRegions) ? [...new Set(kingdomSource.unlockedRegions.filter(id => allowedRegions.includes(id)))].length ? [...new Set(kingdomSource.unlockedRegions.filter(id => allowedRegions.includes(id)))] : ["village", "farm"] : ["village", "farm"],
        marketDay: typeof kingdomSource.marketDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(kingdomSource.marketDay) ? kingdomSource.marketDay : "",
        marketPrices: Object.fromEntries(["carrot", "berry", "grain"].map(id => [id, intInRange(kingdomSource.marketPrices?.[id], 0, 999)])),
        business: { lastBusinessDay: typeof businessSource.lastBusinessDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(businessSource.lastBusinessDay) ? businessSource.lastBusinessDay : "", bestProfit: signedInRange(businessSource.bestProfit), daysOperated: intInRange(businessSource.daysOperated), ordersServed: intInRange(businessSource.ordersServed), totalProfit: signedInRange(businessSource.totalProfit) },
        gemstones: { amethyst:intInRange(gemstonesSource.amethyst,0,99), sapphire:intInRange(gemstonesSource.sapphire,0,99), emerald:intInRange(gemstonesSource.emerald,0,99) }, gemstoneCost:{amethyst:intInRange(gemstoneCostSource.amethyst,0,999999),sapphire:intInRange(gemstoneCostSource.sapphire,0,999999),emerald:intInRange(gemstoneCostSource.emerald,0,999999)}, jewelry,
        lastMood: ["happy", "calm", "worried", "excited"].includes(kingdomSource.lastMood) ? kingdomSource.lastMood : "happy"
      },
      exploration: { ...defaults.exploration, ...exploration,
        visitedAreas: [...new Set(areas)], collectedCoins: [...new Set(coins)], coinClaims, collectedGems,
        openedChests: Array.isArray(exploration.openedChests) ? exploration.openedChests.filter(id => ["final-treasure", "island-cache-1"].includes(id)) : [],
        position: exploration.position && Number.isFinite(Number(exploration.position.x)) && Number.isFinite(Number(exploration.position.z)) ? { x: Math.max(-13.1, Math.min(13.1, Number(exploration.position.x))), z: Math.max(-13.1, Math.min(13.1, Number(exploration.position.z))) } : undefined,
        castleSolved: exploration.castleSolved === true, castleProgress: exploration.castleSolved === true ? 5 : intInRange(exploration.castleProgress, 0, 4), tutorialComplete: exploration.tutorialComplete === true, eventDay: typeof exploration.eventDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(exploration.eventDay) ? exploration.eventDay : "",
        pendingEvent: ["red-envelope", "shop-sale", "npc-help", "small-expense"].includes(exploration.pendingEvent) ? exploration.pendingEvent : "",
        eventsToday: intInRange(exploration.eventsToday, 0, 1)
      }
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return fresh();
      const saved = JSON.parse(raw);
      if (saved.version !== 1 && saved.version !== 2) return fresh();
      return normalize(saved);
    } catch (_) {
      return fresh();
    }
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (_) {
      return false;
    }
  }

  function clear() {
    try { localStorage.removeItem(KEY); } catch (_) { /* storage may be blocked */ }
    return fresh();
  }

  function saveProfile(state) {
    return save(normalize(state));
  }

  function isMuted() {
    try { return localStorage.getItem(SOUND_KEY) === "true"; } catch (_) { return false; }
  }
  function setMuted(value) {
    try { localStorage.setItem(SOUND_KEY, value ? "true" : "false"); } catch (_) { /* optional preference */ }
  }
  window.MoneyQuestStorage = { load, save, saveProfile, normalize, clear, isMuted, setMuted };
})();
