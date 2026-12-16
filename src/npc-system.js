/* NPC memory, branching dialogue, and player-choice effects. */
(function () {
  "use strict";
  const NPCS = {
    shopkeeper: { name: "咪咪", role: "智慧商店浣熊店長", area: "智慧商店村" },
    banker: { name: "歐爺", role: "理財銀行貓頭鷹行員", area: "理財銀行" },
    guardian: { name: "慢慢", role: "森林樹懶守護者", area: "森林農田" },
    architect: { name: "木木", role: "海狸建造大師", area: "建設小鎮" },
    treasurekeeper: { name: "星星", role: "水晶幼龍守護者", area: "失落寶藏城堡" },
    marketfairy: { name: "市場精靈", role: "隱藏彩蛋", area: "森林小徑" }
  };
  const choices = {
    shopkeeper: [{ id: "accept-coin-quest", label: "接下金幣小偵察" }, { id: "accept-shopping-challenge", label: "接下購物預算挑戰" }, { id: "plan-needs", label: "我會先買需要的東西" }],
    banker: [{ id: "save-first", label: "先為目標存一筆" }, { id: "all-invest", label: "把全部金幣投入模擬投資" }, { id: "accept-savings-task", label: "接下儲蓄規劃任務" }],
    guardian: [{ id: "diversify", label: "保留儲蓄，也了解投資風險" }, { id: "guaranteed-return", label: "投資一定會賺錢" }, { id: "accept-risk-task", label: "接下風險判斷挑戰" }, { id: "restore-garden", label: "捐 20 金幣修復村莊花園" }],
    architect: [{ id: "save-build-fund", label: "先存建設基金" }, { id: "open-town", label: "查看小鎮建設" }],
    treasurekeeper: [{ id: "open-castle", label: "前往最終城堡" }],
    marketfairy: [{ id: "market-fairy-gift", label: "你好！我想聽一個市場小提示。" }]
  };

  function memory(state, id) {
    state.npcMemory ||= {};
    state.npcMemory[id] ||= { met: false, interactions: 0, choices: [], lastChoice: "", questComplete: false };
    return state.npcMemory[id];
  }
  function interact(state, id, now = Date.now()) {
    if (!NPCS[id]) return null;
    const m = memory(state, id);
    m.met = true; m.interactions += 1; m.lastVisit = now;
    return m;
  }
  function choose(state, id, choiceId) {
    if (!NPCS[id] || !choices[id]?.some((choice) => choice.id === choiceId)) return false;
    const m = memory(state, id);
    m.lastChoice = choiceId;
    m.choices.push({ id: choiceId, at: Date.now() });
    if (m.choices.length > 20) m.choices = m.choices.slice(-20);
    if (id === "banker") m.savingsPlan = choiceId === "save-first" ? "goal-saver" : "risk-explorer";
    if (id === "guardian") m.riskAwareness = choiceId === "diversify";
    if (id === "shopkeeper" && choiceId === "plan-needs") m.planningIntent = true;
    if (id === "architect" && choiceId === "save-build-fund") m.buildingIntent = true;
    if (id === "shopkeeper" && choiceId === "accept-shopping-challenge") state.quests.shoppingChallenge = { status: "active", acceptedAt: Date.now() };
    if (id === "banker" && choiceId === "accept-savings-task") state.quests.bankerSavings = { status: "active", acceptedAt: Date.now() };
    if (id === "guardian" && choiceId === "accept-risk-task") state.quests.riskChallenge = { status: "active", acceptedAt: Date.now() };
    if (id === "architect" && choiceId === "save-build-fund") state.quests.townBuild = { status: "active", acceptedAt: Date.now() };
    return true;
  }
  function dialogue(state, id) {
    const npc = NPCS[id];
    if (!npc) return null;
    const m = memory(state, id);
    const options = [...(choices[id] || [])];
    if (id === "guardian" && state.story?.shared) {
      const garden = options.findIndex(option => option.id === "restore-garden");
      if (garden >= 0) options[garden] = { id: "close-dialog", label: "花園修復好了，謝謝你！" };
    }
    const questDone = state.quests?.coinScout?.status === "complete" || m.questComplete;
    let text = `${npc.name}：「歡迎來到${npc.area}！一起學習理財吧。」`;
    if (id === "shopkeeper") {
      if (questDone) text = "商店老闆：「謝謝你上次幫忙找回金幣！你最近購物更會先看預算和需要了。」";
      else if ((m.overBudgetAttempts || 0) > 0) text = "商店老闆：「我記得你曾想把超出預算的商品放進購物車。先算總額，再決定買不買，會更安心。」";
      else if (m.planningIntent) text = "商店老闆：「你說會先買需要的東西，這是很好的開始！再看看哪些商品可以等一等。」";
      else if (m.lastShopping && !m.lastShopping.budgetCorrect) text = "商店老闆：「我記得你上次的預算計算還能再檢查一次。先加總商品，再用預算減掉總額，就能知道剩多少。」";
      else if (m.lastShopping && m.lastShopping.needCount < 3) text = "商店老闆：「上次你有幾樣上學用品沒放進購物車。這次先挑必需品，再看看預算還允許哪些想要的商品。」";
      else if ((state.bestScores?.shop || 0) >= 70) text = "商店老闆：「上次購物做得不錯！這次也先分清需要和想要，再查看價格。」";
      else if (m.interactions > 1) text = "商店老闆：「又見面了！願意幫我找回散落在島上的 3 枚金幣嗎？」";
      else text = "咪咪：「歡迎來到我的商店，也歡迎來到金幣村！我以前總忍不住進貨漂亮的新商品，差點讓商店周轉不過來。你願意幫我分清需要和想要嗎？」";
      if (questDone || (state.quests?.coinScout?.status === "active")) return { ...npc, text, options: [{ id: "close-dialog", label: "我知道了" }] };
    } else if (id === "banker") {
      if (m.savingsPlan === "risk-explorer" || m.lastChoice === "all-invest") text = "銀行職員：「你上次選擇把全部金幣投入模擬投資。記得結果可能增加，也可能減少，沒有保證；先留好近期要用的錢。」";
      else if (m.savingsPlan === "goal-saver" || m.lastChoice === "save-first") text = "銀行職員：「你記得先為目標存一筆，這是很好的規劃。接著可以用少量虛擬金幣觀察風險。」";
      else if (m.lastForestScore != null) text = `銀行職員：「我記得你上次的森林任務得了 ${m.lastForestScore} 分。先為近期目標留好儲蓄，再考慮模擬投資。」`;
      else if ((state.bestScores?.forest || 0) >= 70) text = "銀行職員：「你的森林規劃有進步！儲蓄讓你為目標準備，模擬投資則要記得可能有波動。」";
      else if (!state.keys?.shop) text = "銀行職員：「先完成購物村任務取得 KEY 1，再來森林學習儲蓄和風險吧。」";
      else text = "歐爺：「我年輕時沒有儲蓄習慣，遇到急用才知道準備很重要。先訂一個小目標，每次存一點，也能慢慢完成。」";
    } else if (id === "guardian") {
      if (m.riskAwareness === false || m.lastChoice === "guaranteed-return") text = "森林守護者：「你曾說投資一定會賺錢。其實沒有保證的結果；分散用途並保留儲蓄，可以降低遇到變化時的壓力。」";
      else if (m.riskAwareness === true || m.lastChoice === "diversify") text = "森林守護者：「你記得保留儲蓄並理解風險，做得很好！每種選擇都要看用途和可能結果。」";
      else if (m.riskQuizCorrect === true) text = "森林守護者：「你上次答對了投資風險題，知道結果可能上漲也可能下跌。近期要用的錢，記得先留在安全、容易取用的地方。」";
      else if (m.riskQuizCorrect === false) text = "森林守護者：「我記得你上次的風險題還需要練習。模擬投資沒有保證獲利，價值也可能減少；先保留生活需要的錢。」";
      else if (state.accuracy?.forest?.correct > 0) text = "森林守護者：「我看到你已經挑戰過森林問題。試著想想投資下跌時，生活中還有沒有備用金。」";
      else text = state.keys?.shop ? "慢慢：「森林需要時間和照顧。把荒地整理好、種下作物，觀察市場再決定何時出售吧。」" : "慢慢：「先去找咪咪整理商店、練習預算，拿到 KEY 1 後再來森林幫忙。」";
    } else if (id === "architect") {
      const built = Object.keys(state.buildings || {}).filter((key) => state.buildings[key]?.level > 0).length;
      text = built ? `木木：「你已讓 ${built} 座設施落成！先存建設基金，再選最需要的設施升級。」` : m.buildingIntent ? "木木：「我記得你想先存建設基金。房子需要 100 枚金幣，存夠後就能從第一棟開始規劃。」" : "木木：「小鎮建設要先規劃用途和成本。存下建設基金後，就能選擇設施。」";
    } else if (id === "treasurekeeper") {
      text = state.keys?.shop && state.keys?.forest ? "星星：「你收集到兩把 KEY 了！城堡裡的考驗會用到購物、儲蓄和風險判斷，一起找回財富之心吧！」" : `星星：「我是水晶幼龍星星。城堡大門需要兩把 KEY，你目前有 ${Number(Boolean(state.keys?.shop)) + Number(Boolean(state.keys?.forest))} 把。」`;
    } else if (id === "marketfairy") {
      if (state.quests?.marketFairy?.rewardClaimed) text = "市場精靈：「你已經拿到我的小禮物了。記得每天觀察價格，市場的變化不代表一定要立刻買賣。」";
      else if ((state.kingdom?.completedTasks || []).length > 0) text = "市場精靈：「你靠自己的努力賺到了金幣！這份小禮物送給你。市場價格每天會變，先比較再決定。」";
      else text = "市場精靈：「噓……先去完成一份工作，體驗金幣怎麼賺來，再回來找我領取小禮物。」";
    }
    return { ...npc, text, options };
  }
  function recordBudgetAttempt(state) {
    const m = memory(state, "shopkeeper");
    m.overBudgetAttempts = (m.overBudgetAttempts || 0) + 1;
    m.lastBudgetAttempt = Date.now();
  }
  function recordShopResult(state, result) {
    return recordResult(state, "shop", result);
  }
  function recordResult(state, level, result) {
    if (level === "shop") {
      const m = memory(state, "shopkeeper");
      m.lastShopping = { score: result.score, budgetCorrect: result.budgetCorrect, needCount: result.needCount, at: Date.now() };
    } else if (level === "forest") {
      const m = memory(state, "banker");
      m.lastForestScore = result.score;
      const guardian = memory(state, "guardian");
      guardian.riskQuizCorrect = Boolean(result.answers?.risk === 1 && result.answers?.balance === 1);
    }
  }
  function markQuestComplete(state, npcId) { const m = memory(state, npcId); m.questComplete = true; m.questCompletedAt = Date.now(); }
  window.MoneyQuestNPCs = { definitions: NPCS, interact, choose, dialogue, recordBudgetAttempt, recordResult, recordShopResult, markQuestComplete };
})();
