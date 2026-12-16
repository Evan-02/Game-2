/* Gold Coin Village story, chapter progression, and five persistent seals. */
(function () {
  "use strict";
  const SEALS = [
    { id: "earn", name: "努力賺取", icon: "🪙", hint: "完成一份村莊工作" },
    { id: "consume", name: "理性消費", icon: "🛍️", hint: "通過智慧商店，取得 KEY 1" },
    { id: "save", name: "長期儲蓄", icon: "🐷", hint: "達成自己的存款目標" },
    { id: "resource", name: "珍惜資源", icon: "🌱", hint: "完成農田復甦工作" },
    { id: "plan", name: "資產規劃", icon: "🏠", hint: "建好一座小鎮設施" }
  ];
  const CHAPTERS = [
    { id: "prologue", name: "序章：初到金幣村", goal: "認識村民，完成第一份工作並賺取金幣。", story: "小錢獸在森林醒來，遇見了愁眉苦臉的浣熊店長咪咪。村莊中央的財富之心失去光芒，五枚印記也散落各處。咪咪送上冒險背包和 100 枚金幣，邀請小錢獸一起幫助村民。", reward: "冒險背包、村莊地圖與 100 金幣" },
    { id: "shop", name: "第一章：智慧商店的秘密", goal: "分清需要與想要，在預算內完成購物。", story: "咪咪以前總是忍不住進貨漂亮的新玩具，商店卻缺少村民真正需要的用品。小錢獸幫忙整理商品、比較價格並守住預算，找回理性消費印記。", reward: "理性消費印記與 KEY 1" },
    { id: "bank", name: "第二章：銀行的儲蓄考驗", goal: "為自己的目標存下一筆金幣。", story: "貓頭鷹行員歐爺年輕時沒有儲蓄習慣，遇到急用才明白準備的重要。小錢獸設定存錢目標，把一部分收入留給未來，重新點亮銀行金庫。", reward: "長期儲蓄印記與存摺" },
    { id: "farm", name: "第三章：森林農田的復甦", goal: "照顧農田、收成作物，讓資源重新循環。", story: "樹懶守護者慢慢發現荒地與回收物堆在一起。小錢獸清理土地、播種、澆水並收成，再觀察每日行情，學會資源需要時間與照料。", reward: "珍惜資源印記與森林農夫服裝" },
    { id: "builder", name: "第四章：建造大師的挑戰", goal: "先估算材料成本，再完成一座建築。", story: "海狸建造師木木想替村民蓋新家，但木材和石料有限。小錢獸先把房屋拆成地基、牆壁和屋頂，逐項計算成本，完成後讓房屋成為能帶來租金的資產。", reward: "資產規劃印記與小鎮新設施" },
    { id: "castle", name: "第五章：失落寶藏城堡", goal: "取得兩把 KEY，完成城堡的五道理財試煉。", story: "水晶幼龍星星守在城堡深處。五道試煉會考驗購物找零、儲蓄目標、市場利潤、建造預算和風險判斷；每完成一道，財富之心就多亮起一分。", reward: "通往財富之心的道路" },
    { id: "heart", name: "最終章：重新點亮財富之心", goal: "放入五枚印記，讓金幣村恢復繁榮。", story: "小錢獸把五枚印記放回財富之心。光芒照亮商店、銀行、農田與新建的家園。星星授予小錢獸「財富守護者」稱號，金幣村也迎來自由經營的新日子。", reward: "財富守護者稱號、金色背包與自由經營" }
  ];
  function ensure(state) {
    state.story ||= {};
    state.story.seals = Array.isArray(state.story.seals) ? [...new Set(state.story.seals.filter(id => SEALS.some(seal => seal.id === id)))] : [];
    state.story.farmRestored = state.story.farmRestored === true;
    state.story.shared = state.story.shared === true;
    state.story.heartRestored = state.story.heartRestored === true;
    state.story.prologueRewardClaimed = state.story.prologueRewardClaimed === true;
    state.story.chapter = CHAPTERS.some(chapter => chapter.id === state.story.chapter) ? state.story.chapter : "prologue";
    return state.story;
  }
  function refresh(state) {
    const story = ensure(state), tasks = state.kingdom?.completedTasks || [];
    const conditions = {
      earn: tasks.length > 0,
      consume: state.keys?.shop === true,
      save: Number(state.kingdom?.savings || 0) >= Number(state.kingdom?.savingsGoal || 100),
      resource: story.farmRestored || tasks.some(task => /:farmer$/.test(task)),
      plan: Object.values(state.buildings || {}).some(building => Number(building?.level) > 0)
    };
    const newlyEarned = [];
    for (const seal of SEALS) if (conditions[seal.id] && !story.seals.includes(seal.id)) { story.seals.push(seal.id); newlyEarned.push(seal); }
    if (conditions.resource) story.farmRestored = true;
    let chapter = "prologue";
    if (conditions.earn) chapter = "shop";
    if (conditions.consume) chapter = "bank";
    if (conditions.save) chapter = "farm";
    if (story.farmRestored) chapter = "builder";
    if (conditions.plan) chapter = "castle";
    if (state.keys?.shop && state.keys?.forest && state.exploration?.castleSolved) chapter = story.seals.length === SEALS.length ? "heart" : "castle";
    if (story.heartRestored) chapter = "heart";
    story.chapter = chapter;
    return { chapter: CHAPTERS.find(item => item.id === chapter), seals: SEALS.map(seal => ({ ...seal, earned: story.seals.includes(seal.id) })), newlyEarned, allSeals: story.seals.length === SEALS.length, farmRestored: story.farmRestored, shared: story.shared, heartRestored: story.heartRestored };
  }
  function donate(state, amount = 20) {
    const story = ensure(state), coins = Number(state.profile?.coins || 0);
    if (story.shared) return { ok: false, reason: "你已經幫村莊修復過公共花園了，謝謝你！" };
    if (coins < amount) return { ok: false, reason: `修復花園需要 ${amount} 枚金幣，先完成一份工作再來吧。` };
    state.profile.coins -= amount; story.shared = true;
    return { ok: true, amount };
  }
  function restoreHeart(state) {
    const progress = refresh(state);
    if (!state.exploration?.castleSolved) return { ok: false, reason: "先完成城堡的理財考驗。" };
    if (!progress.allSeals) return { ok: false, reason: "五枚財富印記還沒有集齊。" };
    const story = ensure(state);
    if (story.heartRestored) return { ok: true, already: true };
    story.heartRestored = true;
    state.kingdom ||= {};state.kingdom.ownedOutfits ||= [];state.kingdom.equipped ||= {hat:"",top:"",bag:""};
    if(!state.kingdom.ownedOutfits.includes("gold-pack"))state.kingdom.ownedOutfits.push("gold-pack");
    state.kingdom.equipped.bag="gold-pack";
    return { ok: true, already: false };
  }
  window.MoneyQuestStory = { SEALS, CHAPTERS, ensure, refresh, donate, restoreHeart };
})();
