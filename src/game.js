(function () {
  "use strict";

  const C = window.MoneyQuestContent;
  const S = window.MoneyQuestStorage;
  const app = document.getElementById("app");
  const statusBar = document.getElementById("top-status");
  const toastEl = document.getElementById("toast");
  let saved = S.load();
  const K = window.MoneyQuestKingdom;
  K.ensure(saved);
  const Story = window.MoneyQuestStory;
  Story.ensure(saved);
  Story.refresh(saved);
  let screen = "home";
  let characterEditMode = false;
  let helpOpen = false;
  const blankShopRun = () => ({ cart:{}, budgetChoice:"", classifications:{}, useCoupon:false });
  const blankForestRun = () => ({ spend:0, save:0, invest:0, answers:{} });
  const runDrafts = readRunDrafts();
  let shopRun = runDrafts.shop;
  let shopStep = runDrafts.shopStep;
  let forestRun = runDrafts.forest;
  let forestStep = runDrafts.forestStep;
  let toastTimer;
  let miniTimer = null;
  let miniSession = null;
  let miniResult = null;
  let businessSession = null;
  let businessResult = null;
  let soundEnabled = !S.isMuted();
  let audioContext = null;
  let npcDialogId = "";
  let lastNearbyLabel = "";
  let currentRandomEvent = "";
  let pendingWorldNavigation = "";
  let kingdomTab = "jobs";
  let jobSession = null;
  let jewelSession = null;
  let cookingSession = null;
  let cookingNotice = "";
  let investmentResult = null;
  let gardenTimer = null;
  let sprintEnabled = false;
  let lastJobHintText = "";
  const DELIVERY_ROUTES = [
    { package:"📚 書本", destination:"智慧商店", place:"🏪" },
    { package:"🌱 種子", destination:"環保農田", place:"🌾" },
    { package:"🍲 熱湯", destination:"料理小屋", place:"🍳" }
  ];

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => `${Math.round(n)} 元`;
  const shopTotal = () => C.shopItems.reduce((sum, item) => sum + item.price * (shopRun.cart[item.id] || 0), 0);
  const shopDiscount = () => shopRun.useCoupon && saved.inventory.coupons > 0 ? Math.min(10, shopTotal()) : 0;
  const shopPayable = () => shopTotal() - shopDiscount();
  const cartCount = () => Object.values(shopRun.cart).reduce((sum, qty) => sum + qty, 0);
  const totalScore = () => (saved.bestScores.shop || 0) + (saved.bestScores.forest || 0);
  const isPassed = (level) => (saved.bestScores[level] || 0) >= 70;
  function readRunDrafts() {
    const blank={shop:blankShopRun(),shopStep:1,forest:blankForestRun(),forestStep:1};
    try {
      const data=JSON.parse(localStorage.getItem("moneyQuestRunDraftV1")||"null");
      if(!data||data.version!==1)return blank;
      const cart={};
      for(const item of C.shopItems){const quantity=Number(data.shop?.cart?.[item.id]);if(Number.isInteger(quantity)&&quantity>0&&quantity<=6)cart[item.id]=quantity;}
      const cartTotal=C.shopItems.reduce((sum,item)=>sum+item.price*(cart[item.id]||0),0);
      const classifications={};
      for(const item of C.shopItems){const value=data.shop?.classifications?.[item.id];if(value==="need"||value==="want")classifications[item.id]=value;}
      const choice=typeof data.shop?.budgetChoice==="string"?data.shop.budgetChoice:"";
      const pair=choice.match(/^(\d+)\/(\d+)$/);
      const budgetChoice=pair&&Number(pair[1])+Number(pair[2])===C.shopBudget?choice:"";
      const allocation={};let allocationTotal=0;
      for(const key of ["spend","save","invest"]){const value=Number(data.forest?.[key]);if(Number.isInteger(value)&&value>=0&&value<=C.forestBudget&&value%25===0){allocation[key]=value;allocationTotal+=value;}else allocation[key]=0;}
      const answers={};for(const question of C.forestQuestions){const value=Number(data.forest?.answers?.[question.id]);if(Number.isInteger(value)&&value>=0&&value<question.answers.length)answers[question.id]=value;}
      const forest=allocationTotal<=C.forestBudget?{...allocation,answers}:blank.forest;
      const shop=cartTotal<=C.shopBudget?{...blank.shop,cart,budgetChoice,classifications}:blank.shop;
      return {shop,shopStep:Number.isInteger(data.shopStep)?Math.max(1,Math.min(3,data.shopStep)):1,forest,forestStep:Number.isInteger(data.forestStep)?Math.max(1,Math.min(2,data.forestStep)):1};
    } catch (_) { return blank; }
  }

  function saveRunDrafts() {
    try {
      const shop=shopRun.result?blankShopRun():shopRun;
      const forest=forestRun.result?blankForestRun():forestRun;
      localStorage.setItem("moneyQuestRunDraftV1",JSON.stringify({version:1,shopStep:shopRun.result?1:shopStep,shop,forestStep:forestRun.result?1:forestStep,forest}));
    } catch (_) { /* local saves may be disabled; the current run remains playable */ }
  }

  function hasShopDraft() { return !shopRun.result&&(cartCount()>0||Boolean(shopRun.budgetChoice)||Object.keys(shopRun.classifications||{}).length>0); }
  function hasForestDraft() { return !forestRun.result&&(forestRun.spend+forestRun.save+forestRun.invest>0||Object.keys(forestRun.answers||{}).length>0); }
  function startShopRun() { if(shopRun.result){shopRun=blankShopRun();shopStep=1;} saveRunDrafts();return setScreen("shop"); }
  function startForestRun() { if(forestRun.result){forestRun=blankForestRun();forestStep=1;} saveRunDrafts();return setScreen("forest"); }

  function persist() {
    Story.refresh(saved);
    awardAchievements();
    if (!S.save(saved)) showToast("瀏覽器暫時無法保存進度；請勿關閉此頁。", "warn");
    updateStatus();
  }

  function awardAchievements() {
    const unlocked=window.MoneyQuestMeta.updateAchievements(saved);
    if(unlocked.length){S.saveProfile(saved);showToast(`徽章解鎖：${unlocked.map(item=>item.name).join("、")}！金幣獎勵已入帳。`,"success");playSound("level");}
    return unlocked;
  }

  function updateStatus() {
    const keys = `${saved.keys.shop ? "🗝️" : "▫️"} ${saved.keys.forest ? "🗝️" : "▫️"}`;
    statusBar.innerHTML = `<span class="status-pill">${keys} <span>KEY</span></span><span class="status-pill">⭐ ${totalScore()} / 200</span><span class="status-pill">🪙 ${saved.profile.coins} · Lv.${saved.profile.level}</span>`;
    const soundButton = document.getElementById("sound-toggle");
    if (soundButton) {
      soundButton.textContent = soundEnabled ? "🔊 音效開" : "🔇 音效關";
      soundButton.setAttribute("aria-pressed", String(soundEnabled));
      soundButton.setAttribute("aria-label", soundEnabled ? "音效開啟" : "音效關閉");
    }
  }

  function playSound(kind) {
    if (!soundEnabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      audioContext ||= new Audio();
      if (audioContext.state === "suspended") audioContext.resume();
      const notes = { click: [520], coin: [660, 880], correct: [523, 659, 784], wrong: [240, 190], level: [392, 523, 659], key: [659, 880, 1047], chest: [392, 523, 659, 784] }[kind] || [440];
      const start = audioContext.currentTime;
      notes.forEach((frequency, index) => {
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const at = start + index * 0.085;
        osc.type = kind === "wrong" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(frequency, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.11, at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
        osc.connect(gain); gain.connect(audioContext.destination);
        osc.start(at); osc.stop(at + 0.17);
      });
    } catch (_) { /* sound is an optional enhancement */ }
  }

  function showToast(message, kind = "info") {
    toastEl.textContent = message;
    toastEl.className = `toast visible ${kind}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.className = "toast"; }, 2800);
  }

  function setScreen(next) {
    if (screen === "mini-game" && next !== "mini-game") clearMiniTimer();
    if (next !== "world") pendingWorldNavigation = "";
    screen = next;
    render();
    app.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function render() {
    if (gardenTimer) { clearInterval(gardenTimer); gardenTimer = null; }
    document.body.classList.toggle("playing-world", screen === "world");
    document.body.classList.toggle("home-screen-active", screen === "home");
    if (screen !== "world") { window.MoneyQuestThreeWorld?.stop(); sprintEnabled=false; }
    if (!(screen === "character" || (screen === "kingdom" && kingdomTab === "wardrobe"))) window.MoneyQuestCharacterPreview?.stop();
    updateStatus();
    const pages = {
      home: renderHome,
      story: renderStoryLog,
      map: renderMap,
      world: renderWorld,
      town: renderTown,
      room: renderRoom,
      character: renderCharacter,
      kingdom: renderKingdom,
      business: renderBusiness,
      "business-result": renderBusinessResult,
      "quest-log": renderQuestLog,
      "mini-hub": renderMiniHub,
      "mini-game": renderMiniGame,
      "mini-result": renderMiniResult,
      inventory: renderInventory,
      castle: renderCastle,
      shop: renderShop,
      "shop-result": renderShopResult,
      forest: renderForest,
      "forest-result": renderForestResult,
      summary: renderSummary,
      heart: renderHeart
    };
    app.innerHTML = (pages[screen] || renderHome)();
    if (screen === "kingdom" && kingdomTab === "farm") gardenTimer = setInterval(updateGardenCountdowns, 1000);
    if (screen === "character") window.MoneyQuestCharacterPreview?.mount(app.querySelector("#monster-preview-3d"), { color:saved.player.color, look:saved.player.look, gender:saved.player.gender, equipped:saved.kingdom?.equipped });
    if (screen === "kingdom" && kingdomTab === "wardrobe") window.MoneyQuestCharacterPreview?.mount(app.querySelector("#wardrobe-preview-3d"), { color:saved.player.color, look:saved.player.look, gender:saved.player.gender, equipped:saved.kingdom?.equipped });
    app.classList.remove("screen-enter");
    requestAnimationFrame(() => app.classList.add("screen-enter"));
    if (screen === "world") {
      const options = {
      getState: () => saved,
      onCoin: collectWorldCoin,
      onGem: collectWorldGem,
      onChest: collectWorldChest,
      onInteract: showNpcDialog,
      onVisit: visitArea,
      onZone: enterWorldZone,
      onNear: updateNearbyPrompt,
      getJob: () => jobSession,
      onJobHint: updateWorldJobHint,
      onJobInteract: interactWithJobProp,
      onBlocked: (area) => showToast(area === "forest" ? "理財森林需要 KEY 1，先完成智慧購物村任務。" : "寶藏城堡需要 KEY 1 和 KEY 2。", "warn"),
      onPosition: saveWorldPosition
      };
      const frame = app.querySelector(".world-frame");
      window.MoneyQuestThreeWorld?.start(app, options).then(() => {
        if (screen === "world" && frame?.isConnected) { frame.classList.add("world-is-3d");if(jobSession)window.MoneyQuestThreeWorld?.setJobActivity(jobSession); if(pendingWorldNavigation){window.MoneyQuestThreeWorld.navigateTo(pendingWorldNavigation);pendingWorldNavigation="";showToast("路線已標在小地圖上，跟著指引找島民吧！","success");} }
        else window.MoneyQuestThreeWorld?.stop();
      }).catch((error) => {
        console.error("Money Quest requires the local WebGL game server and a WebGL-compatible browser.", error?.message || error);
        window.MoneyQuestThreeWorld?.stop();
        const mount=app.querySelector("#three-world");
        if (screen === "world" && frame?.isConnected && mount) { const detail=escapeHtml(error?.message||"未知錯誤");frame.classList.add("world-webgl-error");mount.innerHTML=`<section class="webgl-start-notice"><span>🛠️</span><h2>冒險地圖載入遇到問題</h2><p>請從遊戲資料夾執行 <strong>Start-Game.ps1</strong>，並使用支援 WebGL 的瀏覽器開啟遊戲。</p><p class="webgl-error-detail">錯誤訊息：${detail}</p><p>若訊息提到 WebGL，請在瀏覽器啟用硬體加速後重新整理。</p></section>`;pendingWorldNavigation=""; }
      });
      showDailyEvent();
    }
  }

  function renderHome() {
    const returning = saved.player.created;
    return `<section class="title-screen" aria-label="Money Quest 遊戲主選單">
      <div class="title-scene" aria-hidden="true"><img src="assets/renders/island_map.png" alt="" loading="eager"><div class="title-scene-shade"></div><span class="title-spark title-spark-one">✦</span><span class="title-spark title-spark-two">✧</span></div>
      <div class="title-menu-panel"><span class="title-chapter-tag">🧭 金幣村冒險 · ${returning ? escapeHtml(Story.refresh(saved).chapter.name) : "新手冒險"}</span>
        <div class="title-logo-row"><span class="title-coin-emblem">🪙</span><div><h1>Money Quest</h1><p>小錢獸的金幣冒險</p></div></div>
        <div class="title-story-copy"><strong>失落的財富之心</strong><p>${returning ? `歡迎回來，${escapeHtml(saved.player.name)}！金幣村正等你繼續探索。` : "失落王國等待重建。建立你的小錢獸，找回五枚印記，讓金幣村重新發光。"}</p></div>
        <nav class="title-menu-actions" aria-label="遊戲主選單">
          <button class="title-continue-button" data-action="start"><span class="title-play-icon">▶</span><span><strong>${returning ? "繼續冒險" : "開始冒險"}</strong><small>${returning ? "從上次離開的地方出發" : "建立角色，踏上旅程"}</small></span><b aria-hidden="true">➜</b></button>
          <div class="title-menu-secondary">${returning ? `<button class="title-menu-button" data-action="customize-character"><span>🎨</span>角色造型</button>` : ""}<button class="title-menu-button" data-action="story-log"><span>📖</span>主線故事</button><button class="title-menu-button" data-action="toggle-help" aria-expanded="${helpOpen}"><span>🎮</span>${helpOpen ? "收起說明" : "玩法說明"}</button></div>
        </nav>
        <div class="title-save-row"><span><i></i>${returning ? "冒險進度已保存" : "新冒險存檔"}</span><button class="title-reset-button" data-action="reset">重設遊戲</button></div>
      </div>
      <div class="title-world-panel"><strong>🌿 金幣村</strong><span>探索島嶼</span><div><b>🛍️ 智慧商店</b><b>🌾 森林農田</b><b>🏦 理財銀行</b><b>🏰 失落城堡</b></div><small>W A S D 移動　·　E 與島民互動</small></div>
      ${helpOpen ? `<section class="title-help-overlay" role="dialog" aria-modal="true" aria-labelledby="title-help-heading"><div class="title-help-card"><button class="title-help-close" data-action="toggle-help" aria-label="關閉玩法說明">×</button><p class="eyebrow">🎮 冒險指南</p><h2 id="title-help-heading">怎麼玩？</h2><ol><li>探索金幣村，找島民接任務、工作賺金幣。</li><li>完成智慧購物任務，達 70 分取得 KEY 1。</li><li>安排消費、儲蓄與模擬投資，通過理財森林取得 KEY 2。</li><li>兩把 KEY 解鎖寶藏城堡；收集五枚印記，點亮財富之心。</li></ol><p>操作：W A S D／方向鍵移動，相機會跟著角色轉向，E 與附近角色互動。遊戲使用虛擬金幣。</p></div></section>` : ""}
    </section>`;
  }

  function renderCharacter() {
    const gender = saved.player.gender || "unspecified";
    const look = saved.player.look || "explorer";
    const looks = [
      ["explorer", "🧢", "探險家", "輕便背包，準備出發"],
      ["farmer", "🌾", "森林夥伴", "草帽造型，親近自然"],
      ["classic", "🎒", "小金日常", "圓滾滾的經典模樣"]
    ];
    const colors = [["#f4bd45","陽光金","sun"],["#f29b79","莓果粉","berry"],["#91c995","森林綠","forest"],["#82b9d3","天空藍","sky"],["#b39ad8","星光紫","star"]];
    const lookOptions = looks.map(([id,icon,label,desc]) => `<label class="look-option"><input type="radio" name="character-look" value="${id}" ${look===id?"checked":""}><span class="look-icon">${icon}</span><span><strong>${label}</strong><small>${desc}</small></span></label>`).join("");
    const colorOptions = colors.map(([color,label,swatch]) => `<label class="color-option swatch-${swatch}" title="${label}"><input type="radio" name="character-color" value="${color}" ${saved.player.color===color?"checked":""}><span aria-label="${label}"></span></label>`).join("");
    return `<section class="creation-shell"><div class="creation-heading"><p class="eyebrow">✨ 冒險從創造夥伴開始 · 1 / 1</p><h1>${characterEditMode?"改變你的冒險造型":"建立你的冒險角色"}</h1><p>取名字、選擇角色稱呼與穿搭，然後就能直接走進王國探索。</p></div>
      <div class="creator-layout"><section class="card creator-form">
        <label class="field-label" for="hero-name">角色名字</label><input id="hero-name" class="answer-select" maxlength="16" value="${escapeHtml(saved.player.name || "小金")}" autocomplete="off" placeholder="輸入你的名字">
        <fieldset class="creator-fieldset"><legend>選擇角色性別</legend><div class="gender-options">
          ${[["boy","🧢","男生"],["girl","🎀","女生"],["unspecified","🌟","不指定"]].map(([id,icon,label])=>`<label class="gender-option"><input type="radio" name="character-gender" value="${id}" ${gender===id?"checked":""}><span>${icon}</span><strong>${label}</strong></label>`).join("")}
        </div><small>性別不會限制你選擇的衣服或任務。</small></fieldset>
        <fieldset class="creator-fieldset"><legend>挑選冒險穿搭</legend><div class="look-options">${lookOptions}</div></fieldset>
        <fieldset class="creator-fieldset"><legend>選擇怪獸顏色</legend><div class="color-options">${colorOptions}<label class="custom-color-option" title="自選顏色">＋<input id="hero-color" type="color" value="${saved.player.color}" aria-label="自選怪獸顏色"></label></div></fieldset>
        <div class="creator-actions">${characterEditMode?`<button class="button secondary" data-action="cancel-character">返回</button>`:""}<button class="button primary large" data-action="create-character">${saved.player.created?"儲存造型並回到遊戲":"進入冒險世界"} ➜</button></div>
      </section><aside class="card creator-preview"><p class="eyebrow">你的 3D 冒險夥伴</p><div class="monster-preview-3d" id="monster-preview-3d" role="img" aria-label="可即時預覽造型的小錢獸 3D 模型"></div><strong id="character-name-preview">${escapeHtml(saved.player.name || "小金")}</strong><small id="character-gender-preview">${gender==="boy"?"男生":gender==="girl"?"女生":"不指定"} · ${looks.find(item=>item[0]===look)?.[2]}</small><p>拖曳角色可查看造型；設定會保存在這台裝置中。</p></aside></div></section>`;
  }

  function updateCharacterPreview() {
    const name = app.querySelector("#hero-name")?.value.trim() || "小金";
    const color = app.querySelector("#hero-color")?.value || app.querySelector('input[name="character-color"]:checked')?.value || saved.player.color;
    const gender = app.querySelector('input[name="character-gender"]:checked')?.value || saved.player.gender || "unspecified";
    const look = app.querySelector('input[name="character-look"]:checked')?.value || saved.player.look || "explorer";
    const preview = app.querySelector("#monster-preview");
    if (preview) { preview.style.setProperty("--monster-color", color); preview.dataset.look = look; }
    const previewName = app.querySelector("#character-name-preview");
    if (previewName) previewName.textContent = name;
    const genderLabel = app.querySelector("#character-gender-preview");
    const lookLabels = { explorer:"探險家", farmer:"森林夥伴", classic:"小金日常" };
    if (genderLabel) genderLabel.textContent = `${gender==="boy"?"男生":gender==="girl"?"女生":"不指定"} · ${lookLabels[look] || lookLabels.explorer}`;
    const gear = app.querySelector("#monster-gear");
    if (gear) gear.textContent = look==="explorer"?"🧢":look==="farmer"?"🌾":"";
    window.MoneyQuestCharacterPreview?.update({color,look,gender});
  }

  function renderWorkStation(id,k) {
    const job=K.JOBS[id],label=id==="recycle"?"環保回收站":"快遞工作站",other=jobSession&&jobSession.id!==id;
    if(jobSession?.id===id)return renderJobChallenge();
    if(other)return `<section class="card job-challenge"><span class="kingdom-icon">${id==="recycle"?"♻️":"📦"}</span><p class="eyebrow">${label}</p><h2>先完成目前的工作</h2><p>你正在進行「${K.JOBS[jobSession.id]?.label||"工作任務"}」。先回到地圖完成或離開那份工作，再來這裡接任務。</p><button class="button secondary" data-action="return-world-job">回到目前工作</button><button class="text-button" data-action="cancel-job">放棄目前工作</button></section>`;
    const done=Boolean(k.jobClaims[`${K.dayKey()}:${id}`]);
    return `<section class="card job-challenge station-job-card"><span class="kingdom-icon">${id==="recycle"?"♻️":"📦"}</span><p class="eyebrow">📍 ${label} · 專屬工作</p><h2>${job.label}</h2><p>${job.lesson}</p><div class="recycle-progress">報酬 🪙 ${job.reward}　·　${done?"今日已完成":"今天可挑戰一次"}</div><p class="muted">${id==="recycle"?"垃圾會散落在村莊各處；接下任務後，靠近垃圾按 E 收集，再回到回收站分類。":"從工作站的紅色寄貨箱取貨，依照目的地標示把包裹送到村莊各處。"}</p><button class="button ${done?"disabled":"green"}" data-action="start-job" data-id="${id}" ${done?"disabled":""}>${done?"今天已完成":"開始這份工作"}</button><button class="button secondary small" data-action="explore">回到冒險地圖</button></section>`;
  }

  function renderKingdom() {
    const k = K.ensure(saved), tab = kingdomTab;
    const tabs = [["jobs","打工任務"],["farm","🌱 環保農田"],["savings","存錢目標"],["cooking","料理小舖"],["investment","📈 投資花園・每日市場"],["jewelry","💎 河谷工坊"],["wardrobe","服飾衣櫃"]].map(([id,label])=>`<button class="button ${tab===id||(id==="jobs"&&tab.startsWith("work-"))?"primary":"secondary"} small" data-action="kingdom-tab" data-id="${id}">${label}</button>`).join("");
    let body = "";
    if (tab === "jobs") body = `<section class="card work-location-board"><p class="eyebrow">🧭 到工作地點開始任務</p><h2>每份工作都在自己的地點</h2><p>先從地圖前往工作站，再靠近櫃台按 E。垃圾回收和包裹配送會帶你探索不同區域。</p><div class="kingdom-cards">${[["recycle","♻️","環保回收站","尋找散落垃圾、分類回收"],["courier-workstation","📦","快遞工作站","從紅色寄貨箱取貨，再送往收件地點"]].map(([id,icon,label,desc])=>{const jobId=id==="recycle"?"recycle":"courier",done=Boolean(k.jobClaims[`${K.dayKey()}:${jobId}`]),active=jobSession?.id===jobId;return `<article class="kingdom-card"><span class="kingdom-icon">${icon}</span><h3>${label}</h3><p>${desc}</p><strong>${active?"任務進行中":done?"今日已完成":`報酬 🪙 ${K.JOBS[jobId].reward}`}</strong><button class="button ${active?"gold":"green"} small" data-action="work-route" data-id="${id}">${active?"回到任務地點":"前往地點"}</button></article>`}).join("")}</div>${jobSession?`<p class="muted">目前進行中：${K.JOBS[jobSession.id].label}。你可以前往對應地點繼續，或回到地圖完成任務。</p><button class="button secondary small" data-action="return-world-job">回到冒險地圖</button>`:""}</section>`;
    if (tab === "work-recycle") body=renderWorkStation("recycle",k);
    if (tab === "work-courier") body=renderWorkStation("courier",k);
    if (tab === "savings") body = `<section class="card saving-goal"><p class="eyebrow">延遲滿足練習</p><h2>存錢筒 🐷</h2><p>目前存款 <strong>${k.savings}</strong> / 目標 ${k.savingsGoal} 枚</p><progress value="${Math.min(k.savings,k.savingsGoal)}" max="${k.savingsGoal}"></progress>${k.savings>=k.savingsGoal?"<p class='success-copy'>🎉 目標達成！你為未來準備好了。</p>":""}<label class="field-label" for="saving-amount">存入金額（手上 ${saved.profile.coins} 枚）</label><input id="saving-amount" class="answer-select" type="number" min="1" max="${saved.profile.coins}" value="10"><button class="button green" data-action="deposit">存進存錢筒</button><button class="button secondary" data-action="withdraw">取出 10 枚</button><p class="muted">近期要用的金幣可以先保留；存款不會自動產生利息。</p></section>`;
    if (tab === "farm") body = renderGarden(k);
    if (tab === "investment") body = renderInvestmentGarden();
    if (tab === "cooking") { body = renderCooking(k); }
    if (tab === "jewelry") body = renderJewelryWorkshop(k);
    if (tab === "wardrobe") { const equippedNames=Object.fromEntries(K.OUTFITS.map(item=>[item.slot,item.label])); body = `<p class="muted">綠色 NEED 代表實用物品；黃色 WANT 代表想要的裝飾。購買或穿戴後，預覽角色會立即更新；回到冒險地圖時也會穿著同一套造型。</p><section class="wardrobe-preview card"><div id="wardrobe-preview-3d" role="img" aria-label="目前穿搭的 3D 小錢獸預覽"></div><div class="wardrobe-current"><p class="eyebrow">✨ 目前穿搭</p><h2>${escapeHtml(saved.player.name)} 的冒險造型</h2><span>帽子 · ${escapeHtml(equippedNames[k.equipped.hat]||"未選擇")}</span><span>上衣 · ${escapeHtml(equippedNames[k.equipped.top]||"經典吊帶褲")}</span><span>背包 · ${escapeHtml(equippedNames[k.equipped.bag]||"冒險背包")}</span></div></section><div class="kingdom-cards">${K.OUTFITS.map(item=>{const owned=k.ownedOutfits.includes(item.id);return `<article class="kingdom-card ${k.equipped[item.slot]===item.id?"outfit-equipped":""}"><span class="kingdom-icon">${item.icon}</span><h3>${item.label}</h3><span class="need-want ${item.kind}">${item.kind==="need"?"NEED 需要":item.kind==="reward"?"劇情獎勵":"WANT 想要"}</span><strong>${owned?"已擁有":item.kind==="reward"?"完成最終章解鎖":`🪙 ${item.cost}`}</strong>${owned?`<button class="button ${k.equipped[item.slot]===item.id?"green":"secondary"} small" data-action="equip" data-id="${item.id}">${k.equipped[item.slot]===item.id?"✓ 穿戴中":"穿戴"}</button>`:item.kind==="reward"?"":`<button class="button primary small" data-action="buy-outfit" data-id="${item.id}">購買並穿戴</button>`}</article>`}).join("")}</div>`; }
    return `<section class="page-heading"><p class="eyebrow">🏰 拯救失落王國 · ${escapeHtml(saved.player.name)}</p><h1>王國生活與理財</h1><p>工作賺取金幣、規劃儲蓄、觀察價格，再決定如何使用資源。</p><div class="kingdom-wallet">🪙 可用 ${saved.profile.coins}　·　🐷 存款 ${k.savings}　·　🎒 背包 ${Object.values(k.inventory).reduce((a,b)=>a+b,0)} 件</div></section><nav class="kingdom-tabs">${tabs}</nav><section class="kingdom-content">${body}</section><div class="sticky-action"><button class="text-button" data-action="explore">← 回到冒險地圖</button><button class="text-button" data-action="town">🏗️ 建設王國</button></div>`;
  }

  function renderGarden(k) {
    const prices=K.rollMarket(saved), now=Date.now();
    const plots=k.gardenPlots.map((plot,index)=>{
      if(!plot)return `<article class="kingdom-card farm-plot-card"><span class="kingdom-icon">🟫</span><h3>田地 ${index+1} · 空地</h3><p>挑選種子，付出成本後開始等待生長。</p><div class="farm-seeds">${Object.entries(K.CROPS).map(([id,crop])=>`<button class="button secondary small" data-action="garden-plant" data-id="${id}" data-plot="${index}">${crop.icon} 種${crop.label} · ${crop.seedCost}元</button>`).join("")}</div></article>`;
      const crop=K.CROPS[plot.cropId],ready=plot.readyAt<=now,seconds=Math.max(0,Math.ceil((plot.readyAt-now)/1000));
      return `<article class="kingdom-card farm-plot-card"><span class="kingdom-icon">${ready?crop.icon:"🌱"}</span><h3>田地 ${index+1} · ${crop.label}</h3><p>${ready?`成熟了！收成 ${crop.yield} 個，今天市價 ${prices[plot.cropId]} 元 / 個。`:`正在生長 · <span class="crop-countdown" data-ready-at="${plot.readyAt}">${seconds} 秒</span>後成熟。`}</p><div class="farm-actions">${ready?`<button class="button green small" data-action="garden-harvest" data-plot="${index}">收成 +${crop.yield}</button>`:`<button class="button secondary small" data-action="garden-water" data-plot="${index}" ${plot.watered?"disabled":""}>${plot.watered?"已澆水 💧":"澆水加快生長 💧"}</button>`}</div><small>${plot.watered?"已澆水，今天不能重複澆灌。":"每日照顧一次，可縮短成熟等待時間。"}</small></article>`;
    }).join("");
    const market=Object.entries(K.GOODS).map(([id,crop])=>`<span>${crop.icon} ${crop.label} <strong>${prices[id]}</strong> 元</span>`).join("");
    return `<section class="card farm-market-card"><p class="eyebrow">🌤️ 今日村莊市集 · ${K.dayKey()}</p><h2>環保農田與每日行情</h2><p>種下作物、澆水照顧，等成熟後收成。價格每天不同，挑選合適時機賣出，看看最後賺了多少。</p><div class="farm-price-strip">${market}</div></section><div class="kingdom-cards farm-plots">${plots}</div><p class="muted">種子是成本；收成先放入背包。到「每日市場」賣出，收入會直接進入錢包。</p>`;
  }

  function renderInvestmentGarden() {
    const plants=[
      {id:"sunflower",icon:"🌼",label:"向陽花田",risk:"小幅波動",swing:10,color:"#f2b943"},
      {id:"orchard",icon:"🍎",label:"果樹園",risk:"中幅波動",swing:25,color:"#71a96a"},
      {id:"crystal",icon:"💎",label:"水晶藤架",risk:"較大波動",swing:40,color:"#8f7bc2"}
    ];
    const k=K.ensure(saved),latest=k.investmentLog.at(-1),result=investmentResult||latest&&{...latest,label:plants.find(plant=>plant.id===latest.plantId)?.label||"投資植物",value:100+latest.change};
    const resultCard=result?`<section class="card feedback-card investment-result" aria-live="polite"><p class="eyebrow">📊 ${investmentResult?"本次模擬結果":"上次的模擬結果"}</p><h2>${result.change>=0?"🌱 長出新芽了！":"🍃 遇到市場逆風"}</h2><p>你把 100 枚練習金幣放進「${result.label}」，價值${result.change>=0?"增加":"減少"} ${Math.abs(result.change)} 枚，現在是 <strong>${result.value} 枚</strong>。</p><p class="muted">投資價值會波動；練習幣不會改變你的遊戲錢包或存款。</p></section>`:"";
    const history=k.investmentLog.slice(-5).reverse();
    const historyCard=history.length?`<section class="card investment-history"><p class="eyebrow">🗓️ 最近的練習紀錄</p><ul>${history.map(entry=>{const plant=plants.find(item=>item.id===entry.plantId);return `<li><span>${entry.day} · ${plant?.icon||"🌱"} ${plant?.label||"投資植物"}</span><strong class="${entry.change>=0?"positive":"negative"}">${entry.change>=0?"+":""}${entry.change}　→　${100+entry.change} 枚</strong></li>`;}).join("")}</ul></section>`:"";
    return `<section class="card farm-market-card investment-garden-hero"><p class="eyebrow">🌱 投資花園 · 每日市場</p><h2>觀察行情，買進或出售收藏</h2><p>農作物、料理、寶石和首飾都可以在這裡交易。行情每天變動，先看價格和背包數量，再決定現在買賣或繼續等待。</p><div class="farm-price-strip"><span>📅 今日行情 <strong>${K.dayKey()}</strong></span><span>🪙 錢包 <strong>${saved.profile.coins}</strong> 枚</span><span>🎒 背包商品會依市價買賣</span></div></section>${renderInvestmentMarket()}<section class="card farm-market-card investment-garden-hero"><p class="eyebrow">🎲 理財練習 · 看見風險與報酬</p><h2>種下投資植物</h2><p>使用不會扣錢的練習金幣，體驗不同風險可能帶來的漲跌。</p><div class="farm-price-strip"><span>🪙 練習本金 <strong>100</strong> 枚</span><span>🔒 不扣錢包、不動存款</span><span>🎲 漲跌機會各 50%</span></div></section>${resultCard}${historyCard}<div class="kingdom-cards investment-plant-cards">${plants.map(plant=>`<article class="kingdom-card"><span class="kingdom-icon">${plant.icon}</span><h3>${plant.label}</h3><p>模擬價值可能上漲 ${plant.swing} 枚，也可能下跌 ${plant.swing} 枚。</p><span class="need-want want">${plant.risk}</span><button class="button green small" data-action="simulate-investment" data-id="${plant.id}">種下並觀察市場</button></article>`).join("")}</div><p class="muted">比較不同波動幅度，思考近期要用的錢為什麼需要保留。這是兒童理財模擬活動，不代表真實投資結果。</p>`;
  }

  function renderInvestmentMarket(){
    const market=K.investmentMarket(saved),cards=market.items.map(item=>{const trendIcon=item.trend==="up"?"📈":item.trend==="down"?"📉":"➡️",trendText=item.trend==="up"?`漲 ${item.change}`:item.trend==="down"?`跌 ${Math.abs(item.change)}`:"持平";return `<article class="kingdom-card investment-market-card"><span class="kingdom-icon">${item.icon}</span><h3>${item.label}</h3><span class="need-want ${item.kind==="jewelry-stock"?"want":"need"}">${item.kind==="produce"?"農作物":item.kind==="food"?"料理":item.kind==="gem"?"寶石":item.kind==="jewelry"?"我的首飾":"首飾商品"}</span><strong>今日 ${item.price} 枚 <small>· 參考價 ${item.base}</small></strong><span class="market-trend trend-${item.trend}" title="與昨天的市價比較">${trendIcon} 比昨天${trendText}</span><p>${item.kind==="jewelry-stock"?"市場展示商品，可買來收藏或之後轉售。":item.kind==="jewelry"?"出售時依今日首飾行情結算。":`背包持有 ${item.owned} 個 · 可按今日市價買進或出售。`}</p><div class="market-actions">${item.kind==="jewelry"?"":`<button class="button secondary small" data-action="investment-trade" data-id="${item.id}" data-side="buy">買 1 件</button>`}<button class="button green small" data-action="investment-trade" data-id="${item.id}" data-side="sell" ${item.kind==="jewelry-stock"||!item.owned?"disabled":""}>賣 1 件</button></div></article>`}).join("");
    return `<section class="card investment-market"><p class="eyebrow">🏪 金幣村自由市場 · ${market.day}</p><h2>農產、料理、寶石與首飾</h2><p>漲跌標記比較昨天和今天的價格。出售會顯示扣除已知成本後的損益；衣服、工具和任務道具不參與市場。</p><div class="market-trend-legend"><span class="trend-up">📈 比昨天漲價</span><span class="trend-down">📉 比昨天跌價</span><span class="trend-flat">➡️ 價格持平</span></div><div class="kingdom-cards investment-market-grid">${cards}</div></section>`;
  }

  function updateGardenCountdowns() {
    if (screen !== "kingdom" || kingdomTab !== "farm") return;
    const now=Date.now();
    app.querySelectorAll(".crop-countdown").forEach(node=>{const readyAt=Number(node.dataset.readyAt),left=Math.max(0,Math.ceil((readyAt-now)/1000));node.textContent=left?`${left} 秒`:"成熟了！可收成";});
    app.querySelectorAll('[data-action="garden-water"]').forEach(button=>{const plot=saved.kingdom.gardenPlots[Number(button.dataset.plot)];if(plot&&plot.readyAt<=now){button.outerHTML=`<button class="button green small" data-action="garden-harvest" data-plot="${button.dataset.plot}">收成 +${K.CROPS[plot.cropId].yield}</button>`;}});
  }

  function renderCooking(k) {
    var session=cookingSession;
    if(!session){
      var prices=K.rollMarket(saved);
      var cards=Object.entries(K.RECIPES).map(function(entry){var id=entry[0],r=entry[1];
        var items=Object.entries(r.inputs).map(function(pair){var g=pair[0],q=pair[1],item=K.GOODS[g],own=k.inventory[g]||0;return "<li>"+item.icon+" "+item.label+" × "+q+"　"+(own>=q?"✅ 已備齊":"還差 "+(q-own)+" 個")+"</li>";}).join("");
        var cost=Object.entries(r.inputs).reduce(function(sum,pair){var g=pair[0],q=pair[1];return sum+Math.max(0,q-(k.inventory[g]||0))*prices[g];},0);
        return '<article class="kingdom-card cooking-recipe-card"><span class="kingdom-icon">'+(id==="soup"?"🍲":"🥧")+'</span><p class="eyebrow">🧺 備料清單</p><h3>'+r.label+'</h3><ul class="cooking-shopping-list">'+items+'</ul><p>缺料採購約 🪙 '+cost+'</p><p class="cooking-stock">展示架現貨：<strong>'+(k.inventory[id]||0)+' 份</strong></p><button class="button primary small" data-action="start-cooking" data-id="'+id+'">👩‍🍳 開始備料與製作</button></article>';
      }).join("");
      var stock=Object.keys(K.RECIPES).reduce(function(sum,id){return sum+(k.inventory[id]||0);},0);
      return '<section class="cooking-process card"><p class="eyebrow">👩‍🍳 料理小舖 · 備料 → 烹飪 → 逐客營業</p><h2>先準備料理，再開門做生意</h2><p>看清備料清單，到市場採買或自己收成；進廚房親手料理，完成後放上展示架。開店時逐位接待客人、每單自行定價。</p><div class="cooking-stage-steps"><span class="current">① 🧺 備料</span><span>② 🍳 烹飪小遊戲</span><span>③ 🧾 逐位客人定價</span></div></section>'+(cookingNotice?'<section class="card cooking-notice"><span>✨</span><p>'+cookingNotice+'</p></section>':"")+'<div class="kingdom-cards">'+cards+'</div>'+renderMealSales(k)+(stock?'<p class="muted">營業只會使用展示架現貨；每成交一單就售出一份料理。</p>':"");
    }
    var recipe=K.RECIPES[session.recipeId];
    if(session.phase==="prep"){
      var prices=K.rollMarket(saved);
      var rows=Object.entries(recipe.inputs).map(function(pair){var g=pair[0],q=pair[1],item=K.GOODS[g],own=k.inventory[g]||0,missing=Math.max(0,q-own);return "<li>"+item.icon+" "+item.label+" × "+q+"　"+(missing?"背包 "+own+" 個 · 還差 "+missing+" · 市價約 "+prices[g]+" 元/個":"已備齊 ✓")+"</li>";}).join("");
      var ready=Object.entries(recipe.inputs).every(function(pair){return (k.inventory[pair[0]]||0)>=pair[1];});
      return '<section class="cooking-process card"><p class="eyebrow">👩‍🍳 第 1 階段 · 備料與採購</p><h2>'+recipe.label+'備料清單</h2><p>缺料可到投資花園購買，或到環保農田種植、收成。</p><ul class="cooking-shopping-list">'+rows+'</ul><div class="cooking-source-actions"><button class="button green small" data-action="kingdom-tab" data-id="investment">📈 去每日市場</button><button class="button secondary small" data-action="kingdom-tab" data-id="farm">🌱 去環保農田</button></div><p>'+session.feedback+'</p><button class="button gold" data-action="begin-cooking" '+(ready?"":"disabled")+'>備料完成，進廚房 ➜</button><button class="button secondary small" data-action="cancel-cooking">取消料理</button></section>';
    }
    if(session.phase==="cook"&&session.step<0){
      var added=session.added||{};
      var ingredientCards=Object.entries(recipe.inputs).map(function(pair){var g=pair[0],q=pair[1],item=K.GOODS[g],n=added[g]||0,done=n>=q;return '<article class="cooking-ingredient-card '+(done?"ingredient-added":"")+'"><span class="need-want need">🟢 NEED 必需食材</span><h3>'+item.icon+" "+item.label+'</h3><p>需要 '+q+' 個 · 已放入 '+n+' / '+q+'</p><button class="button small '+(done?"green":"secondary")+'" data-action="add-cooking-ingredient" data-id="'+g+'" '+(done?"disabled":"")+'>'+(done?"✓ 已放進鍋裡":"➕ 放入 "+item.label)+'</button></article>';}).join("");
      var ready=Object.entries(recipe.inputs).every(function(pair){return (added[pair[0]]||0)===pair[1];});
      var bowlItems=Object.entries(recipe.inputs).map(function(pair){return Array(added[pair[0]]||0).fill(K.GOODS[pair[0]].icon).join(" ");}).filter(Boolean).join(" ")||"等候食材";
      var ingredientList=Object.entries(recipe.inputs).map(function(pair){return "<li>"+K.GOODS[pair[0]].icon+" "+K.GOODS[pair[0]].label+"　"+(added[pair[0]]||0)+"/"+pair[1]+"</li>";}).join("");
      return '<section class="cooking-process card"><p class="eyebrow">👩‍🍳 第 2 階段 · 食材入鍋</p><h2>照著清單，把食材放進料理碗</h2><div class="cooking-kitchen-scene"><div class="kitchen-bowl" aria-label="料理碗">🥣<span>'+bowlItems+'</span></div><div class="kitchen-counter">今日食譜<ul>'+ingredientList+'</ul></div></div><p>綠色 NEED 是必需食材；糖果是黃色 WANT，不能代替食譜材料。</p><div class="cooking-ingredient-grid">'+ingredientCards+'<button class="cooking-ingredient-card cooking-want-card" data-action="cooking-distractor"><span class="need-want want">🟡 WANT 想要</span><h3>🍬 閃亮糖果</h3><p>看起來誘人，但不是料理需要的食材。</p></button></div><p>'+session.feedback+'</p><button class="button gold" data-action="begin-cooking-steps" '+(ready?"":"disabled")+'>放料完成，開始烹飪</button></section>';
    }
    var step=session.step||0,stirs=session.stirs||0,steps=["洗淨並切好食材","掌握火候翻炒","裝盤完成料理"],icons=["🔪","🍳","🍽️"];
    var track=steps.map(function(label,i){return '<span class="'+(i<step?"done":"")+' '+(i===step?"current":"")+'"><b>'+(i<step?"✓":icons[i])+'</b>'+label+'</span>';}).join("");
    var meter=step===1?'<div class="stir-meter">'+[0,1,2].map(function(i){return '<i class="'+(i<stirs?"filled":"")+'"></i>';}).join("")+'</div><small>翻炒 '+stirs+' / 3 次</small>':"";
    var icon=step===0?"🚿":step===1?"🍳":"🍽️",label=step===0?"洗淨並切好食材":step===1?"翻炒一次（"+(stirs+1)+" / 3）":"裝盤完成料理";
    return '<section class="cooking-process card"><p class="eyebrow">👩‍🍳 第 2 階段 · 烹飪小遊戲 · 第 '+(step+1)+' / 3 步</p><h2>'+recipe.label+'正在製作</h2><div class="cooking-playfield"><div class="cooking-step-track">'+track+'</div><div class="kitchen-action-scene"><div class="kitchen-food-icons">'+Object.keys(recipe.inputs).map(function(g){return "<span>"+K.GOODS[g].icon+"</span>";}).join("")+'</div><div class="kitchen-pan '+(step===1?"pan-active":"")+'">'+icon+'<span class="pan-steam">♨</span></div><div class="kitchen-cook-caption"><strong>'+steps[step]+'</strong><span>'+(step===1?"跟著火候提示連續翻炒三次。":"跟著步驟完成料理。")+'</span>'+meter+'</div></div></div><p class="cooking-feedback" aria-live="polite">'+session.feedback+'</p><button class="button gold large cooking-action-button" data-action="cooking-step" data-step="'+step+'">'+icon+" "+label+'</button><button class="button secondary small" data-action="cancel-cooking">暫停料理</button></section>';
  }
  function renderMealSales(k){
    var items=Object.entries(K.RECIPES).filter(function(pair){return (k.inventory[pair[0]]||0)>0;});
    if(!items.length)return '<section class="meal-sale-panel card"><p class="eyebrow">🧾 第 3 階段 · 開門營業</p><h2>先做好料理，展示架有現貨才能開賣</h2><p>完成的餐點會保留在展示架，之後逐位接待客人並自訂價格。</p></section>';
    var cards=items.map(function(pair){var id=pair[0],r=pair[1];return '<article class="meal-sale-card"><span class="kingdom-icon">'+(id==="soup"?"🍲":"🥧")+'</span><h3>'+r.label+'</h3><p>展示架現貨 <strong>'+(k.inventory[id]||0)+' 份</strong> · 單份食材成本已記錄</p></article>';}).join("");
    return '<section class="meal-sale-panel card"><p class="eyebrow">🧾 第 3 階段 · 開門營業與逐客自訂定價</p><h2>料理完成！逐位接待客人</h2><p>每位客人想買的餐點與可接受價格不同。太貴會離開；成交就售出一份現貨，結算真實成本與毛利。</p><div class="meal-sale-grid">'+cards+'</div><button class="button gold large" data-action="start-business">🔔 開門營業・逐位自訂價格</button></section>';
  }
  function renderJewelryWorkshop(k) {
    const steps=["清洗寶石","切磨形狀","細心拋光","鑲上金屬座"], session=jewelSession;
    const process=session?`<section class="jewel-process card"><p class="eyebrow">寶石加工 · 動手完成四個步驟</p><h2>${K.GEMSTONES[session.gemId].icon} ${K.GEMSTONES[session.gemId].label} → ${K.JEWELRY_DESIGNS[session.designId].icon} ${K.JEWELRY_DESIGNS[session.designId].label}</h2><p>依序點亮工具，完成加工後就能放進展示櫃。鑲座材料費 ${K.JEWELRY_DESIGNS[session.designId].settingCost} 元。</p><div class="jewel-steps">${steps.map((label,index)=>`<button class="jewel-step ${index<session.step?"done":""} ${index===session.step?"current":""}" data-action="jewel-process" data-step="${index}" ${index===session.step?"":"disabled"}><span>${index<session.step?"✓":index+1}</span>${label}</button>`).join("")}</div><p class="jewel-feedback" aria-live="polite">${escapeHtml(session.feedback||"從第一步開始，照順序使用工具。")}</p><button class="button secondary small" data-action="cancel-jewelry">先收起工具</button></section>`:"";
    const options=(items,selected)=>items.map(([id,item])=>`<option value="${id}" ${id===selected?"selected":""}>${item.icon} ${item.label}</option>`).join("");
    const saleItems=k.jewelry.length?`<section class="card jewel-showcase"><p class="eyebrow">完成品展示櫃</p><h2>做好的首飾</h2><div class="jewel-items">${k.jewelry.map(item=>{const gem=K.GEMSTONES[item.gemId],design=K.JEWELRY_DESIGNS[item.designId];return `<article class="jewel-item"><span>${design.icon}</span><div><strong>${gem.label}${design.label}</strong><small>參考價 ${item.marketBase||item.salePrice} 元 · 到投資花園查看今日行情</small></div><button class="button gold small" data-action="investment-trade" data-id="jewel-${item.id}" data-side="sell">每日市場出售</button></article>`;}).join("")}</div></section>`:`<p class="muted">完成的首飾會放入背包；也能到投資花園查看每日行情，買賣各種首飾。</p>`;
    return `<section class="jewel-hero"><div><p class="eyebrow">🌊 河谷尋寶 · 動手加工 · 買賣賺取差額</p><h2>把河邊寶石做成首飾</h2><p>沿著河岸尋找發光的紫水晶、藍寶石和綠寶石。走近就能撿起；帶回工坊清洗、切磨、拋光、鑲嵌，再決定何時出售。</p></div><div class="jewel-wallet">${Object.entries(K.GEMSTONES).map(([id,gem])=>`<span>${gem.icon} ${gem.label} ${k.gemstones[id]}</span>`).join("")}</div></section>${process}<section class="jewel-bench card"><div><p class="eyebrow">首飾工作桌</p><h2>挑選寶石與款式</h2><p>目前材料：${Object.entries(K.GEMSTONES).map(([id,gem])=>`${gem.icon} ${gem.label} ${k.gemstones[id]} 顆`).join("　·　")}</p></div><div class="jewel-controls"><label>使用寶石<select id="jewel-gem" class="answer-select">${options(Object.entries(K.GEMSTONES),"amethyst")}</select></label><label>製作款式<select id="jewel-design" class="answer-select">${options(Object.entries(K.JEWELRY_DESIGNS),"ring")}</select></label></div><div class="jewel-cost-note">加工時會扣除鑲座成本，完成後會顯示售價與毛利。選擇後按下「開始加工」。</div><button class="button primary" data-action="start-jewelry" ${session?"disabled":""}>開始加工</button><p class="muted">還沒有寶石？到河谷沿岸走走，靠近發光的寶石就會自動收集。</p></section>${saleItems}`;
  }

  function renderQuestLog() {
    const story = Story.refresh(saved);
    const definitions=[
      {id:"coinScout",npc:"shopkeeper",name:"金幣小偵察",icon:"🪙",goal:"接受浣熊店長的委託，探索島上並收集 3 枚金幣。",reward:"25 金幣 · 20 EXP"},
      {id:"shoppingChallenge",npc:"shopkeeper",name:"購物預算挑戰",icon:"🛍️",goal:"把 NEED 和 WANT 分清楚，在預算內完成購物。",reward:"達 70 分取得 KEY 1"},
      {id:"bankerSavings",npc:"banker",name:"儲蓄規劃",icon:"🏦",goal:"完成理財森林情境，安排消費、儲蓄與投資。",reward:"推進 KEY 2"},
      {id:"riskChallenge",npc:"guardian",name:"風險判斷挑戰",icon:"🌲",goal:"了解投資結果會變動，替近期目標保留儲蓄。",reward:"推進 KEY 2"},
      {id:"townBuild",npc:"architect",name:"小鎮建設",icon:"🏗️",goal:"先規劃成本，再建造一座小鎮設施。",reward:"建設 EXP · 解鎖新設施"},
      {id:"marketFairy",npc:"marketfairy",name:"市場精靈的祕密禮物",icon:"✨",goal:"完成一份工作後，在森林小徑找到市場精靈。",reward:"15 金幣 · 1 張提示"}
    ];
    const cards=definitions.map(q=>{const progress=saved.quests[q.id]||{},isHidden=q.id==="marketFairy"&&!saved.kingdom.completedTasks.length&&!progress.rewardClaimed,status=progress.status==="complete"?"已完成":progress.status==="active"?"進行中":isHidden?"待發現":"尚未接取",detail=q.id==="coinScout"&&progress.status==="active"?`探索金幣：${Math.min(3,saved.exploration.collectedCoins.length)} / 3`:`獎勵：${q.reward}`;return `<article class="quest-log-card ${progress.status==="complete"?"quest-finished":""}"><div class="quest-log-icon">${q.icon}</div><div class="quest-log-copy"><div><h2>${q.name}</h2><span class="quest-status ${progress.status==="complete"?"done":progress.status==="active"?"active":""}">${status}</span></div><p>${isHidden?"完成工作後，這位島民才會現身。":q.goal}</p><small>${detail}</small></div><button class="button ${progress.status==="complete"?"secondary":"green"} small" data-action="quest-navigate" data-id="${q.npc}" ${progress.status==="complete"||isHidden?"disabled":""}>${progress.status==="complete"?"已完成":isHidden?"尚未出現":"前往島民"}</button></article>`;}).join("");
    return `<section class="page-heading quest-log-heading"><p class="eyebrow">📜 金幣村冒險手帳</p><h1>任務與王國目標</h1><p>財富之心由五種理財力量守護。完成任務、幫助村民，一步步讓金幣村恢復繁榮。</p></section><section class="card story-progress-card"><div><p class="eyebrow">${story.chapter.name}</p><h2>目前目標</h2><p>${story.chapter.goal}</p></div><div class="story-seal-row">${story.seals.map(seal=>`<span class="story-seal ${seal.earned?"earned":""}" title="${seal.earned?"已取得":seal.hint}">${seal.icon}<small>${seal.name}</small></span>`).join("")}</div><p class="muted">已取得 ${saved.story.seals.length} / 5 枚印記　·　找樹懶慢慢幫助村莊花園，可完成分享支線。</p></section><section class="quest-log-list">${cards}</section><div class="sticky-action"><button class="button secondary" data-action="story-log">📖 閱讀主線故事</button><button class="button primary" data-action="explore">回到冒險島</button><button class="text-button" data-action="map">查看關卡與寶箱</button></div>`;
  }

  function renderStoryLog() {
    const progress=Story.refresh(saved),activeIndex=Story.CHAPTERS.findIndex(chapter=>chapter.id===progress.chapter.id);
    const chapters=Story.CHAPTERS.map((chapter,index)=>{const status=index<activeIndex?"已完成":index===activeIndex?"進行中":"待解鎖";return `<article class="story-chapter-card ${index===activeIndex?"story-current":""} ${index<activeIndex?"story-done":""}"><div class="story-chapter-marker">${index<activeIndex?"✓":index+1}</div><div><p class="eyebrow">${status} · ${index===activeIndex?"目前章節目標："+chapter.goal:"獎勵："+chapter.reward}</p><h2>${chapter.name}</h2><p>${chapter.story}</p></div></article>`}).join("");
    return `<section class="page-heading"><p class="eyebrow">📖 Money Quest 主線劇情</p><h1>小錢獸的金幣冒險：失落的財富之心</h1><p>閱讀金幣村的故事，看看每一章如何把理財練習變成村莊重建。</p></section><section class="card story-progress-card"><h2>📜 金幣村的傳說</h2><p>財富之心由賺取、儲蓄、消費、規劃與分享五種力量守護。村民忘記平衡金錢與資源後，魔法風暴吹散五枚金色印記，城堡也被迷霧封住。勇敢的小錢獸將和村民一起找回智慧，讓金幣村重新繁榮。</p><div class="story-seal-row">${progress.seals.map(seal=>`<span class="story-seal ${seal.earned?"earned":""}">${seal.icon}<small>${seal.name}</small></span>`).join("")}</div></section><section class="story-chapter-list">${chapters}</section><div class="sticky-action"><button class="button primary large" data-action="continue-story">${saved.player.created?"回到金幣村探索":"先建立我的小錢獸"} ➜</button><button class="text-button" data-action="quest-log">查看任務手帳</button></div>`;
  }

  function renderJobChallenge() {
    const { id, step, feedback } = jobSession, job = K.JOBS[id];
    if(id==="recycle"){
      const sorted=jobSession.sorted||{},items=K.RECYCLABLES.map(item=>`<button draggable="true" class="recycle-item ${sorted[item.id]?"sorted":""} ${jobSession.selected===item.id?"selected":""}" data-action="recycle-item" data-id="${item.id}" data-drag-item="${item.id}" ${sorted[item.id]?"disabled":""}><span>${item.icon}</span><strong>${item.name}</strong><small>${sorted[item.id]?"✅ 已分類":"拖曳或先點選"}</small></button>`).join("");
      const bins=K.RECYCLE_BINS.map(bin=>`<button class="recycle-bin" data-action="recycle-bin" data-id="${bin.id}" aria-label="放入${bin.name}"><span>${bin.icon}</span><strong>${bin.name}</strong></button>`).join("");
      const found=Object.keys(jobSession.collected||{}).length;
      if(jobSession.phase!=="sort")return `<section class="card job-challenge recycle-challenge"><span class="kingdom-icon">♻️</span><p class="eyebrow">環保小尖兵 · 島上尋寶</p><h2>${jobSession.phase==="return"?"垃圾都找齊了！回收站分類":"到村莊各處撿起垃圾"}</h2><p>${jobSession.phase==="return"?"沿小地圖回到環保回收站，按 E 開始分類，完成後才領工作報酬。":"走到出現互動提示的垃圾旁，按 E 撿起。香蕉皮、紙箱、瓶子、鋁罐和舊電池散落在不同區域。"}</p><div class="recycle-progress">已撿起 ${found} / ${K.RECYCLABLES.length} 件</div><button class="button secondary" data-action="return-world-job">回到冒險地圖</button><button class="text-button" data-action="cancel-job">離開工作</button></section>`;
      return `<section class="card job-challenge recycle-challenge"><span class="kingdom-icon">♻️</span><p class="eyebrow">環保小尖兵 · 動手分類</p><h2>把收集的回收物放回正確桶子</h2><p>先點選一件剛才撿到的垃圾，再點它的分類桶；手機也能操作。答錯可再試，不會扣金幣。</p>${feedback?`<p class="job-feedback" aria-live="polite">${escapeHtml(feedback)}</p>`:""}<div class="recycle-progress">完成分類 ${Object.keys(sorted).length} / ${K.RECYCLABLES.length} 件</div><div class="recycle-items">${items}</div><div class="recycle-bins">${bins}</div><button class="text-button" data-action="cancel-job">離開工作</button></section>`;
    }
    if(id==="courier"){
      const delivered=jobSession.delivered||{};
      return `<section class="card job-challenge courier-challenge"><span class="kingdom-icon">📦</span><p class="eyebrow">村莊快遞員 · 實際跑腿送貨</p><h2>${jobSession.selected==null?"到紅色寄貨箱取下一件包裹":"把包裹送到指定收件箱"}</h2><p>${jobSession.selected==null?"小地圖標出中央取貨站與各收件地點。逐件取貨、走到對應地點的紅色箱子旁按 E。":"手上包裹："+DELIVERY_ROUTES[jobSession.selected].package+"。看看任務提示，找到正確地點的紅色收件箱。"}</p>${feedback?`<p class="job-feedback" aria-live="polite">${escapeHtml(feedback)}</p>`:""}<div class="recycle-progress">已送達 ${Object.keys(delivered).length} / ${DELIVERY_ROUTES.length} 件</div><button class="button secondary" data-action="return-world-job">回到送貨地圖</button><button class="text-button" data-action="cancel-job">離開工作</button></section>`;
    }
    return "";
  }

  function completeJobChallenge() {
    const id = jobSession?.id;
    if (!id || !K.JOBS[id]) return;
    const result = K.doJob(saved,id);
    jobSession = null;
    if (!result.ok) { showToast(result.reason,"warn"); return render(); }
    persist(); playSound("coin");
    showToast(`工作完成！獲得 ${result.reward} 枚金幣${result.produce?`和 ${result.produce} 根胡蘿蔔`:""}${result.materials?"，並回收木材與石材各 1 個":""}。${result.lesson}`,"success");
    render();
  }

  function sortRecycleItem(itemId,binId){
    if(!jobSession||jobSession.id!=="recycle"||jobSession.phase!=="sort")return;
    const result=K.sortRecyclable(itemId,binId);if(!result.valid)return;
    jobSession.sorted||={};
    if(jobSession.sorted[itemId])return;
    if(!result.correct){jobSession.selected=itemId;jobSession.feedback=`${result.item.icon} ${result.item.name}不屬於「${result.bin?.name||"這一類"}」，再看看材質標示。`;playSound("wrong");return render();}
    jobSession.sorted[itemId]=true;jobSession.selected="";jobSession.feedback=`✅ 分對了！${result.item.name}回到資源循環，正確分類是「${result.bin.name}」。`;
    playSound("correct");if(Object.keys(jobSession.sorted).length===K.RECYCLABLES.length)return completeJobChallenge();render();
  }

  function interactWithJobProp(prop){
    if(!jobSession||!prop)return;
    if(jobSession.id==="recycle"&&prop.type==="recycle-pickup"){
      if(jobSession.phase!=="collect")return;jobSession.collected||={};if(jobSession.collected[prop.id])return;jobSession.collected[prop.id]=true;const item=K.RECYCLABLES.find(entry=>entry.id===prop.id);jobSession.feedback=`撿到${item?.name||"回收物"}！再找找其他垃圾。`;playSound("correct");if(Object.keys(jobSession.collected).length===K.RECYCLABLES.length){jobSession.phase="return";jobSession.feedback="五件垃圾都找齊了！回到環保回收站，按 E 開始分類。";}window.MoneyQuestThreeWorld?.setJobActivity(jobSession);render();return;
    }
    if(jobSession.id==="courier"){
      if(prop.type==="courier-pickup"){
        if(jobSession.selected!=null){jobSession.feedback="先把手上的包裹送達，再來取下一件。";showToast(jobSession.feedback,"info");return;}
        const next=DELIVERY_ROUTES.findIndex((_,index)=>!jobSession.delivered?.[index]);if(next<0)return completeJobChallenge();jobSession.selected=next;jobSession.feedback=`📦 取到${DELIVERY_ROUTES[next].package}，目的地是${DELIVERY_ROUTES[next].destination}。`;playSound("click");window.MoneyQuestThreeWorld?.setJobActivity(jobSession);showToast(jobSession.feedback,"success");render();return;
      }
      if(prop.type==="courier-stop"){
        if(jobSession.selected==null){showToast("先到中央紅色寄貨箱取貨。","info");return;}const index=Number(prop.index),route=DELIVERY_ROUTES[jobSession.selected];if(index!==jobSession.selected){jobSession.feedback=`這件${route.package}要送到${route.destination}，這個箱子不是正確目的地。`;playSound("wrong");showToast(jobSession.feedback,"warn");render();return;}jobSession.delivered||={};jobSession.delivered[index]=true;jobSession.selected=null;jobSession.feedback=`✅ ${route.package}送達${route.destination}！回中央寄貨箱再取下一件。`;playSound("correct");window.MoneyQuestThreeWorld?.setJobActivity(jobSession);if(Object.keys(jobSession.delivered).length===DELIVERY_ROUTES.length)return completeJobChallenge();showToast(jobSession.feedback,"success");render();
      }
    }
  }

  function startBusinessDay(){
    const result=K.beginShopDay(saved);if(!result.ok)return showToast(result.reason,"warn");
    const remaining={soup:saved.kingdom.inventory.soup||0,tart:saved.kingdom.inventory.tart||0};
    result.orders=result.orders.filter(order=>{if(!remaining[order.recipe])return false;remaining[order.recipe]--;return true;});
    if(!result.orders.length)return showToast("展示架上還沒有可賣的料理；先完成一道菜再開門營業。","warn");
    businessSession={...result,inventory:{...saved.kingdom.inventory},inventoryCost:{...saved.kingdom.inventoryCost},price:25,feedback:"逐位接待客人。每單先看料理成本，再調整售價。"};businessResult=null;setScreen("business");
  }
  function renderBusiness(){
    if(!businessSession)return renderKingdom();
    const session=businessSession,finished=session.completed,order=session.orders[session.index],quote=order?K.quoteShopOrder(session,order):null;
    if(finished)return `<section class="page-heading"><p class="eyebrow">🧾 智慧商店 · 今日營業</p><h1>最後一位客人離開了</h1><p>檢查收銀台，確認營收、食材成本和毛利。</p></section><section class="card business-settlement"><div class="business-customer">🏪</div><div class="business-ledger"><p>營業收入 <strong>${money(session.grossRevenue)}</strong></p><p>料理實際成本 <strong>− ${money(session.ingredientCost)}</strong></p><p>補貨實際支出 <strong>− ${money(session.cashSpent)}</strong></p><p class="business-profit ${session.profit<0?"loss":""}">本日毛利 <strong>${session.profit<0?"− ":"+ "}${money(Math.abs(session.profit))}</strong></p><small>成本沿用烹飪時記錄的食材成本；成交會售出一份料理。</small></div><button class="button gold large" data-action="finish-business">結算營業成果</button><button class="text-button" data-action="cancel-business">放棄本次營業（不改金幣）</button></section>`;
    const suggested=Math.max(5,Math.min(100,Math.ceil((quote.ingredientsCost+10)/5)*5));if(session.price===25&&session.index===0)session.price=suggested;
    const margin=session.price-quote.ingredientsCost;
    const customer=order.icon,recipe=quote.recipe;
    return `<section class="page-heading business-heading"><p class="eyebrow">🧾 店鋪經營 · 排隊 ${session.orders.length-session.index} 位</p><h1>忙碌時段：自己定價</h1><p>客人會依自己的預算決定買不買。太貴可能離開；太便宜或成本估錯，忙完也可能沒賺到錢。</p></section><section class="business-layout"><article class="card business-customer-card"><div class="business-queue" aria-label="排隊進度">${session.orders.map((entry,i)=>`<span class="${i<session.index?"served":i===session.index?"current":""}">${i<session.index?"✓":entry.icon}</span>`).join("")}</div><div class="customer-portrait">${customer}</div><p class="eyebrow">第 ${session.index+1} 位客人 · ${order.customer}</p><h2>想買一份${recipe.label}</h2><p class="muted">看看這位客人的預算提示，為眼前這份餐點自己設定售價。</p><div class="business-stock">🪙 手上 ${money(session.coins)}　·　展示架現貨 ${session.inventory[order.recipe]||0} 份</div></article><article class="card business-price-card"><label for="business-price" class="field-label">調整這份料理的標價</label><div class="price-display">🪙 <output id="business-price-value">${money(session.price)}</output></div><input id="business-price" type="range" min="5" max="100" step="5" value="${session.price}" aria-describedby="business-price-help"><div class="price-range-labels"><span>平價 5 元</span><span>較高 100 元</span></div><div id="business-price-help" class="business-cost-panel"><span>這份料理的實際成本 <strong>${money(quote.ingredientsCost)}</strong></span><span>預估毛利 <strong id="business-margin" class="${margin<0?"loss":""}">${margin<0?"− ":"+ "}${money(Math.abs(margin))}</strong></span></div><p id="business-customer-reaction" class="business-reaction" aria-live="polite">${margin<0?"⚠️ 售價低於食材成本，成交可能會虧損。":"客人準備好了，報價後看看他會不會接受。"}</p><p class="muted">太貴客人會離開，餐點會留在展示架；成交則售出一份已備好的料理。</p><button class="button gold large" data-action="business-offer">報價並接待客人 ➜</button><p class="business-feedback" aria-live="polite">${escapeHtml(session.feedback)}</p><button class="text-button" data-action="cancel-business">離開廚房（放棄本次、不扣金幣）</button></article></section>`;
  }
  function renderBusinessResult(){
    const result=businessResult;if(!result)return renderKingdom();
    return `<section class="result-hero ${result.profit>=0?"success":"retry"}"><div class="result-emoji">${result.profit>=0?"🪙":"🧾"}</div><p class="eyebrow">店鋪營業 · 成績單</p><h1>${result.profit>=0?"營業結束！":"今天小小虧損"}</h1><p>接待 ${result.served} 位客人，${result.left} 位沒有成交。</p><div class="business-ledger"><p>營業收入 <strong>${money(result.revenue)}</strong></p><p>料理實際成本 <strong>− ${money(result.cost)}</strong></p><p>補貨支出 <strong>− ${money(result.cashSpent)}</strong></p><p class="business-profit ${result.profit<0?"loss":""}">毛利 <strong>${result.profit<0?"− ":"+ "}${money(Math.abs(result.profit))}</strong></p><p>錢袋餘額 <strong>${money(result.coins)}</strong></p></div><p>回想每位客人的反應，下次可以調整價格。營業成果已保存。</p><div class="sticky-action"><button class="button primary" data-action="return-cooking">回料理小舖</button><button class="button secondary" data-action="explore">回冒險島</button></div></section>`;
  }
  function offerBusinessOrder(){
    if(!businessSession)return;
    const price=Number(app.querySelector("#business-price")?.value||businessSession.price);
    const outcome=K.offerShopPrice(businessSession,price);if(!outcome.ok)return showToast(outcome.reason,"warn");
    businessSession.feedback=outcome.reason;playSound(outcome.status==="sold"?"coin":"wrong");
    if(outcome.finished)return render();
    const order=businessSession.orders[businessSession.index],quote=K.quoteShopOrder(businessSession,order);
    businessSession.price=Math.max(5,Math.min(100,Math.ceil((quote.ingredientsCost+10)/5)*5));
    render();
  }

  function renderMap() {
    const shopScore = saved.bestScores.shop == null ? "尚未挑戰" : `${saved.bestScores.shop} / 100 分`;
    const forestScore = saved.bestScores.forest == null ? "尚未挑戰" : `${saved.bestScores.forest} / 100 分`;
    return `<section class="page-heading"><p class="eyebrow">🗺️ 冒險地圖</p><h1>選擇你的任務</h1><p>完成任務取得 KEY，兩把都收集就能打開寶箱。</p></section>
      <section class="map-showcase"><img src="assets/renders/island_map.png" alt="低多邊形理財冒險島地圖"><span class="map-pin pin-shop">🛍️ 智慧購物村</span><span class="map-pin pin-forest">🌲 理財森林</span><span class="map-pin pin-guide">🧑‍🏫 理財導師</span></section>
      <section class="map-grid">
        <article class="level-card shop-level"><div class="level-illustration">🏘️<span>🛍️</span></div><div class="level-info"><div class="level-title-row"><h2>1. 智慧購物村</h2>${saved.keys.shop ? `<span class="key-badge">🗝️ KEY 1</span>` : `<span class="open-badge">🔓 已解鎖</span>`}</div><p>用 200 元完成購物，分辨需要與想要。</p><div class="level-meta"><span>最高成績：${shopScore}</span><span>挑戰 ${saved.attempts.shop} 次</span></div><button class="button primary" data-action="enter-shop">${hasShopDraft() ? "繼續上次任務" : saved.keys.shop ? "再次挑戰" : "進入第一關"} <span aria-hidden="true">➜</span></button></div></article>
        <article class="level-card forest-level ${saved.keys.shop ? "" : "locked"}"><div class="level-illustration">🌲<span>🪙</span></div><div class="level-info"><div class="level-title-row"><h2>2. 理財森林</h2>${saved.keys.forest ? `<span class="key-badge">🗝️ KEY 2</span>` : saved.keys.shop ? `<span class="open-badge">🔓 已解鎖</span>` : `<span class="lock-badge">🔒 需要 KEY 1</span>`}</div><p>規劃 500 元，認識儲蓄、投資與風險。</p><div class="level-meta"><span>最高成績：${forestScore}</span><span>挑戰 ${saved.attempts.forest} 次</span></div><button class="button ${saved.keys.shop ? "green" : "disabled"}" data-action="enter-forest" ${saved.keys.shop ? "" : "disabled"}>${saved.keys.shop ? (hasForestDraft() ? "繼續上次任務" : saved.keys.forest ? "再次挑戰" : "進入第二關") : "先完成第一關"} <span aria-hidden="true">➜</span></button></div></article>
      </section>
      <section class="treasure-card ${saved.keys.shop && saved.keys.forest ? "ready" : ""}"><div class="treasure-icon">${saved.keys.shop && saved.keys.forest ? "🎁" : "🧰"}</div><div><h2>${saved.keys.shop && saved.keys.forest ? "寶箱可以開啟了！" : "最終寶箱"}</h2><p>${saved.keys.shop && saved.keys.forest ? "你收集齊兩把 KEY，來看看你的冒險成果吧。" : `目前 KEY：${saved.keys.shop ? "🗝️" : "▫️"} ${saved.keys.forest ? "🗝️" : "▫️"} / 2`}</p></div><button class="button ${saved.keys.shop && saved.keys.forest ? "gold" : "disabled"}" data-action="open-chest" ${saved.keys.shop && saved.keys.forest ? "" : "disabled"}>${saved.keys.shop && saved.keys.forest ? "開啟寶箱" : "尚未解鎖"}</button></section>
      <section class="explore-callout card"><div><p class="eyebrow">🧭 新增冒險探索</p><h2>走出任務卡，看看島上還有什麼</h2><p>用方向鍵或 WASD 移動，靠近島民按 E 對話，也能收集散落金幣。</p></div><button class="button green" data-action="explore">探索冒險島 ➜</button><button class="button secondary" data-action="town">🏗️ 小鎮建設</button><button class="button gold" data-action="minigames">🎮 小遊戲</button></section>
      <div class="map-footer"><button class="text-button" data-action="home">← 回首頁</button><span>目前總分 <strong>${totalScore()}</strong> / 200　·　🪙 ${saved.profile.coins} 枚冒險金幣</span></div>`;
  }

  function renderWorld() {
    lastJobHintText="";
    const story = Story.refresh(saved);
    const questTitles = { coinScout:"金幣小偵察", shoppingChallenge:"購物預算挑戰", bankerSavings:"儲蓄規劃", riskChallenge:"風險判斷挑戰", townBuild:"小鎮建設" };
    const entries=Object.entries(questTitles), active=entries.find(([id])=>saved.quests[id]?.status==="active");
    const next=active||entries.find(([id])=>saved.quests[id]?.status!=="complete");
    const completed=entries.filter(([id])=>saved.quests[id]?.status==="complete").length;
    const firstTask=next||["explore","自由探索"], status=saved.quests[firstTask[0]]?.status;
    const taskText=jobSession?.id==="recycle"?jobSession.phase==="return"?`回收分類（${Object.keys(jobSession.collected||{}).length} / ${K.RECYCLABLES.length}）`:`尋找散落垃圾（${Object.keys(jobSession.collected||{}).length} / ${K.RECYCLABLES.length}）`:jobSession?.id==="courier"?jobSession.selected==null?`去中央紅箱取貨（已送 ${Object.keys(jobSession.delivered||{}).length} / ${DELIVERY_ROUTES.length}）`:`送${DELIVERY_ROUTES[jobSession.selected].package}到${DELIVERY_ROUTES[jobSession.selected].destination}`:status==="active"&&firstTask[0]==="coinScout"?`收集 3 枚金幣（${Math.min(3,saved.exploration.collectedCoins.length)} / 3）`:status==="active"&&firstTask[0]==="townBuild"?"建造一座小鎮設施，完成建設任務。":status==="active"?"前往任務地點完成挑戰，領取學習獎勵。":firstTask[0]==="coinScout"?"找浣熊店長接下任務，開始探索。":firstTask[0]==="explore"?"和島民交談，尋找下一個冒險任務。":"找任務 NPC 接下挑戰。";
    return `<section class="world-game-screen"><div class="world-frame"><div id="three-world" role="img" aria-label="Money Quest 可自由探索的 3D 理財冒險島"></div>
      <button class="world-map-toggle" data-action="toggle-map" aria-expanded="false" aria-label="打開王國全景地圖（M）">🗺️ 地圖 <kbd>M</kbd></button><div class="world-time-weather" id="world-time-weather" aria-live="polite">☀️ 白天 · 晴朗</div>
      <div class="world-minimap-hud"><div class="map-panel-heading"><strong>🗺️ 王國全景地圖 <small>・北 ↑</small></strong><button class="map-close" data-action="toggle-map" aria-expanded="true" aria-label="關閉地圖">×</button></div><div class="minimap-orb"><canvas id="world-minimap" width="300" height="300" aria-label="王國全景地圖：圖示標出各商店、工坊、農田、任務地點與金幣"></canvas></div><div class="map-zoom-controls"><button data-map-zoom="out" aria-label="縮小地圖">−</button><small id="map-zoom-label">全島</small><button data-map-zoom="in" aria-label="放大地圖">＋</button></div><div class="minimap-legend"><button class="map-route-link" data-action="world-navigate" data-id="shop" title="自動前往智慧商店村">🛍️ 商店　➜</button><button class="map-route-link" data-action="world-navigate" data-id="kitchen" title="自動前往料理小屋">🍳 廚房　➜</button><button class="map-route-link" data-action="world-navigate" data-id="farm" title="自動前往蔬果農田">🌾 農田　➜</button><button class="map-route-link" data-action="world-navigate" data-id="recycle" title="自動前往環保回收站">♻️ 回收　➜</button><button class="map-route-link" data-action="world-navigate" data-id="bank" title="自動前往理財銀行">🏦 銀行　➜</button><button class="map-route-link" data-action="world-navigate" data-id="investment" title="自動前往投資花園">📈 投資花園　➜</button><button class="map-route-link" data-action="world-navigate" data-id="forest" title="自動前往理財森林">🌲 森林　➜</button><button class="map-route-link" data-action="world-navigate" data-id="jewelry" title="自動前往河谷寶石工坊">💎 河谷工坊　➜</button><button class="map-route-link" data-action="world-navigate" data-id="town" title="自動前往建設小鎮">🏗️ 建造　➜</button><button class="map-route-link" data-action="world-navigate" data-id="island-cache-1" title="自動前往隱藏寶箱">🎁 寶箱　➜</button><button class="map-route-link" data-action="world-navigate" data-id="castle" title="自動前往寶藏城堡">🏰 城堡　➜</button><button class="map-route-link" data-action="world-navigate" data-id="courier-workstation" title="自動前往快遞工作站">📮 工作地點　➜</button><span>🔵 你</span><span>🪙 金幣</span></div></div>
      <div class="world-quest-hud ${jobSession?.id==="recycle"?"compact-recycle-task":""}"><strong>${jobSession?.id==="recycle"?"♻️ 環保小尖兵":jobSession?.id==="courier"?"📦 村莊快遞員":`📜 ${story.chapter.name}`}</strong>${jobSession?.id==="recycle"?`<span id="quest-completed-count">${taskText}</span>`:`<span id="quest-detail">${jobSession?"取包裹 → 送到指定紅箱 → 領報酬":story.chapter.goal}</span><span id="quest-completed-count">財富印記 ${saved.story.seals.length} / 5　·　${taskText}</span><span id="nearby-prompt">找找 NPC 或散落的金幣</span>`}</div>
      <div class="world-overlay world-keys">${saved.keys.shop ? "🗝️" : "▫️"} ${saved.keys.forest ? "🗝️" : "▫️"} <small>KEY</small></div>
      <div class="mobile-joystick" id="world-joystick" aria-label="觸控方向搖桿"><span></span></div>
      <div class="world-action-hud"><button class="button gold small" data-action="world-interact" id="world-interact" aria-hidden="true" hidden disabled>互動 E</button><button class="button secondary small" data-action="world-jump">⬆️ 跳躍</button><button class="button secondary small" data-action="world-sprint" aria-pressed="${sprintEnabled}">🏃 ${sprintEnabled?"停止跑步":"跑步"}</button><button class="button secondary small" data-action="town">🏗️ 建造</button><button class="button secondary small" data-action="inventory">🎒 背包</button><button class="button primary small" data-action="quest-log">📋 任務</button>${jobSession?`<button class="button secondary small" data-action="cancel-job">離開工作</button>`:""}</div>
      <div class="world-controls"><div><button data-move="up" aria-label="往前">▲</button></div><div><button data-move="left" aria-label="往左">◀</button><button data-move="down" aria-label="往後">▼</button><button data-move="right" aria-label="往右">▶</button></div><small>WASD 移動 · Shift 跑 · Space 跳 · E 互動</small></div>

      ${saved.exploration.tutorialComplete ? "" : `<section class="world-tutorial" role="dialog" aria-modal="true" aria-labelledby="tutorial-title"><button class="tutorial-close" data-action="dismiss-tutorial" aria-label="關閉操作指引" title="關閉操作指引">×</button><div class="tutorial-emblem">🧭</div><p class="eyebrow">歡迎來到理財冒險島</p><h2 id="tutorial-title">${escapeHtml(saved.player.name)}，準備好探索了嗎？</h2><p>島民會給你工作與理財任務。完成任務可以賺金幣、重建王國，並逐步收集 KEY。</p><div class="tutorial-steps"><span><kbd>W A S D</kbd><small>或方向鍵移動</small></span><span><kbd>🎥 鏡頭</kbd><small>角色轉向時相機會平滑跟上</small></span><span><kbd>E</kbd><small>和附近島民互動</small></span><span><kbd>🗺️ 小地圖</kbd><small>找區域與任務地點</small></span></div><button class="button green large" data-action="dismiss-tutorial">開始自由探索 ✨</button><small class="tutorial-note">需要操作提示時，可在右上任務欄查看。</small></section>`}
      <section class="world-dialog npc-dialog" id="npc-dialog" role="dialog" aria-labelledby="npc-dialog-speaker" aria-live="polite" hidden></section><section class="world-dialog event-dialog" id="event-dialog" hidden aria-live="polite"></section>
      </div></section>`;
  }

  function renderTown() {
    const progress = window.MoneyQuestTown.progress(saved);
    const kingdom = K.ensure(saved);
    const housePlan = window.MoneyQuestTown.level(saved,"house") ? "" : `<section class="house-plan card"><div><p class="eyebrow">建築師任務 · 組件預算</p><h2>先規劃第一間小屋</h2><p>組件合計 100 枚。每件都要付費；買齊地基、牆面和屋頂後才能蓋房子。</p></div><div class="house-parts">${window.MoneyQuestTown.houseParts.map(part=>{const bought=kingdom.houseParts.includes(part.id);return `<button class="button ${bought?"green":"secondary"} small" data-action="buy-house-part" data-id="${part.id}" ${bought?"disabled":""}>${bought?"✅":"➕"} ${part.icon} ${part.name} · ${part.cost}</button>`}).join("")}</div><strong>已投入 ${kingdom.housePartsPaid} / 100 · 手上 ${saved.profile.coins} 枚</strong></section>`;
    const rentPanel = window.MoneyQuestTown.level(saved,"shop") ? `<section class="rent-panel card"><div><p class="eyebrow">🏪 資產收入</p><h2>小鎮商店出租中</h2><p>商店 Lv.${window.MoneyQuestTown.level(saved,"shop")}，每日可領 ${window.MoneyQuestTown.level(saved,"shop")*8} 枚租金。累計收入 ${kingdom.rentEarned||0} 枚。</p></div><button class="button gold" data-action="claim-rent" ${kingdom.lastRentDate===K.dayKey()?"disabled":""}>${kingdom.lastRentDate===K.dayKey()?"今天已領取":"領取今日租金"}</button></section>` : "";
    const cards = window.MoneyQuestTown.catalog.map((building) => {
      const quote = window.MoneyQuestTown.quote(saved, building.id);
      const current = window.MoneyQuestTown.level(saved, building.id);
      const unavailable = quote.locked || quote.maxed;
      const due = building.id === "house" && quote.action === "build" ? Math.max(0,quote.cost-kingdom.housePartsPaid) : quote.cost;
      const lowCoins = quote.valid && saved.profile.coins < due;
      const label = quote.maxed ? "最高等級" : quote.locked ? "尚未解鎖" : lowCoins ? `還差 ${due - saved.profile.coins} 枚` : quote.action === "build" ? "建造設施" : `升級至 Lv.${quote.nextLevel}`;
      return `<article class="building-card ${current ? "built" : ""} ${quote.locked ? "building-locked" : ""}"><div class="building-icon">${building.icon}</div><div class="building-copy"><h3>${building.name}<span>${current ? `Lv.${current}` : "尚未建造"}</span></h3><p>${building.description}</p><small>${quote.locked || quote.maxed ? quote.reason : `還需 ${due} 枚金幣`}</small></div><button class="button ${lowCoins ? "disabled" : current ? "secondary" : "primary"} small" data-action="town-build" data-id="${building.id}" ${unavailable ? "disabled" : ""}>${label}</button></article>`;
    }).join("");
    return `<section class="scene-banner town-scene"><img src="assets/renders/island_map.png" alt="冒險島上的建設小鎮"><div><span class="scene-tag">🏗️ 建設小鎮</span><strong>把冒險金幣變成大家需要的設施</strong><small>在格線上擺積木；回收工作會取得材料，或用金幣購買。</small></div></section><section class="page-heading"><p class="eyebrow">小鎮繁榮度 · ${progress.percent}%</p><h1>規劃建設，一步一步升級</h1><p>冒險任務的獎勵可用於建造；先看解鎖條件，再決定設施順序。</p></section><div class="town-overview card"><span>🪙 金幣 <strong>${saved.profile.coins}</strong></span><span>🏘️ 已建設 <strong>${progress.built} / ${progress.total}</strong></span><span>⬆️ 升級次數 <strong>${progress.upgrades}</strong></span><div class="budget-meter"><progress value="${progress.percent}" max="100" aria-label="小鎮建設進度">${progress.percent}%</progress></div></div>${rentPanel}${housePlan}<section class="building-grid">${cards}</section>${renderTownWorkshop(kingdom)}<section class="town-preview-note"><span>🌟</span><p>建築與積木會出現在 3D 島上。完成小屋後，走到北側木屋入口按 E 進去布置房間。</p></section><div class="sticky-action"><button class="text-button" data-action="explore">← 回到 3D 小鎮</button><button class="text-button" data-action="map">回任務地圖</button></div>`;
  }

  function renderTownWorkshop(k) {
    const materials=k.materials||{wood:0,stone:0};
    const placed=(k.placedObjects||[]).map((obj,index)=>{const type=window.MoneyQuestTown.buildTypes[obj.type];return `<article class="placed-piece"><span>${type.icon}</span><strong>${type.label}</strong><small>格線 X ${obj.x} · Z ${obj.z}</small><button class="button secondary small" data-action="salvage-object" data-index="${index}">拆解回收</button></article>`;}).join("")||`<p class="muted">建造區還沒有積木，先買建材或完成回收工作取得材料。</p>`;
    const options=Object.entries(window.MoneyQuestTown.buildTypes).map(([id,type])=>`<option value="${id}">${type.icon} ${type.label}</option>`).join("");
    const decor=(window.MoneyQuestTown.roomDecor||[]).map(item=>{const owned=k.roomDecor.includes(item.id);return `<article class="placed-piece"><span>${item.icon}</span><strong>${item.label}</strong><small>${owned?"已放進房間":"裝飾需求"} · ${owned?"":"🪙 "+item.cost}</small>${owned?`<span class="need-want want">已擁有</span>`:`<button class="button secondary small" data-action="buy-room-decor" data-id="${item.id}" ${window.MoneyQuestTown.level(saved,"house")?"":"disabled"}>購買並布置</button>`}</article>`;}).join("");
    return `<section class="town-workshop card"><p class="eyebrow">🧩 自由積木建造 · 24 格建造區</p><h2>選物件、定位置、放進小鎮</h2><p>用 X / Z 格線座標決定擺放位置；同一格不能重疊。拆解可回收材料。</p><div class="material-wallet"><span>🪵 木材 <strong>${materials.wood}</strong></span><span>🪨 石材 <strong>${materials.stone}</strong></span></div><div class="material-shop"><button class="button secondary small" data-action="buy-material" data-id="wood">買木材 × 1 · 6 元</button><button class="button secondary small" data-action="buy-material" data-id="stone">買石材 × 1 · 8 元</button><span>環保回收工作：完成分類可得木材與石材。</span></div><div class="placement-controls"><label>建造物件<select id="place-type" class="answer-select">${options}</select></label><label>X 格<input id="place-x" class="answer-select" type="number" min="16" max="30" value="22"></label><label>Z 格<input id="place-z" class="answer-select" type="number" min="11" max="25" value="21"></label><button class="button green" data-action="place-object">放置物件</button></div><div class="placed-piece-list">${placed}</div></section><section class="town-workshop room-decor-shop card"><p class="eyebrow">🛏️ 我的房間 · 自我表達也是一種選擇</p><h2>挑選房間擺設</h2><p>先建好小屋，再用金幣挑選想要的家具。已買的擺設會記錄在存檔，並出現在房間展示區。</p><div class="room-decor-list">${decor}</div></section>`;
  }

  function renderRoom() {
    const decor=new Set(K.ensure(saved).roomDecor||[]),items={bed:"🛏️ 小床",lamp:"🪔 床頭燈",rug:"🟨 彩色地毯",plant:"🪴 窗邊盆栽"};
    return `<section class="room-screen"><header class="room-heading"><p class="eyebrow">🏠 金幣村 · 我的房間</p><h1>${escapeHtml(saved.player.name)}的小屋</h1><p>在這裡休息、整理背包，也能回到建造工作台添購擺設。</p></header><section class="room-stage"><div class="room-back-wall"></div><div class="room-furniture room-bed ${decor.has("bed")?"furnished":""}">${decor.has("bed")?"🛏️":"空位"}</div><div class="room-furniture room-rug ${decor.has("rug")?"furnished":""}">${decor.has("rug")?"🟨":"地毯空位"}</div><div class="room-furniture room-lamp ${decor.has("lamp")?"furnished":""}">${decor.has("lamp")?"🪔":"燈具空位"}</div><div class="room-furniture room-plant ${decor.has("plant")?"furnished":""}">${decor.has("plant")?"🪴":"盆栽空位"}</div><div class="room-wall-sign">小錢獸的家</div></section><section class="room-inventory card"><h2>我的房間物品</h2>${[...decor].map(id=>`<span>${items[id]}</span>`).join("")||"<p>房間還很空。到建設小鎮挑幾件喜歡的擺設吧。</p>"}</section><div class="sticky-action"><button class="button secondary" data-action="town">🪚 房間佈置與建造</button><button class="button primary" data-action="leave-room">回到村莊探索</button></div></section>`;
  }

  function renderMiniHub() {
    const cards=window.MoneyQuestMinigames.definitions.map((game)=>{
      const reason=window.MoneyQuestMinigames.lockedReason(saved,game);
      const best=saved.miniGames[game.id]?.bestScore;
      return `<article class="mini-card ${reason?"mini-locked":""}"><span class="mini-icon">${game.icon}</span><div><h2>${game.name}</h2><p>${game.description}</p><small>${reason?`🔒 ${reason}`:best!=null?`最佳成績 ${best} 分 · ${saved.miniGames[game.id].attempts} 次挑戰`:`限時 ${game.duration} 秒`}</small></div><button class="button ${reason?"disabled":"primary"} small" data-action="start-minigame" data-id="${game.id}" ${reason?"disabled":""}>${reason?"尚未解鎖":"開始挑戰"}</button></article>`;
    }).join("");
    return `<section class="page-heading"><p class="eyebrow">🎮 Money Quest 小遊戲廣場</p><h1>換個玩法練習理財</h1><p>不同挑戰會用移動、配對、預算規劃、解謎和快速判斷來練習。</p></section><section class="mini-hub-grid">${cards}</section><section class="card mini-reward-note"><strong>🎁 挑戰獎勵</strong><p>每一種小遊戲首次達到 60 分，可領一次冒險金幣和 EXP。挑戰成績會保留最佳紀錄。</p></section><div class="sticky-action"><button class="text-button" data-action="map">← 回任務地圖</button><button class="text-button" data-action="explore">去冒險島探索</button></div>`;
  }

  function renderMiniGame() {
    if(!miniSession)return renderMiniHub();
    const game=window.MoneyQuestMinigames.definitions.find(item=>item.id===miniSession.id);
    let play="";
    if(miniSession.id==="coin-rush"){
      const cells=Array.from({length:64},(_,i)=>{const x=i%8,y=Math.floor(i/8);const coin=miniSession.coinsRemaining.find(c=>c.x===x&&c.y===y);const hero=miniSession.player.x===x&&miniSession.player.y===y;return `<span class="mini-cell ${coin?`coin-cell coin-value-${coin.value}`:""} ${hero?"hero-cell":""}" title="${coin?`${coin.value} 分金幣`:""}">${hero?"🧒":coin?`🪙<small>${coin.value}</small>`:""}</span>`;}).join("");
      play=`<p>用方向鍵或 WASD 移動小小冒險家，收集 1–3 分的金幣！</p><div class="coin-rush-layout"><div class="coin-board" aria-label="8乘8金幣收集棋盤">${cells}</div><div class="mini-pad"><button data-action="mini-move" data-dx="0" data-dy="-1">▲</button><div><button data-action="mini-move" data-dx="-1" data-dy="0">◀</button><button data-action="mini-move" data-dx="0" data-dy="1">▼</button><button data-action="mini-move" data-dx="1" data-dy="0">▶</button></div></div></div><p>已收集 ${miniSession.correct} / ${window.MoneyQuestMinigames.coinPositions.length} 枚 · ${miniSession.points} 分</p>`;
    }else if(miniSession.id==="chest-puzzle"){
      play=`<div class="puzzle-clue"><span>🗝️ 線索</span><p>小島商店找零：你付 50 元買了 18 元的牛奶和麵包，應該找回多少元？</p><strong>輸入找零金額，開啟線索寶箱。</strong></div>${saved.inventory.clues?`<button class="button secondary small" data-action="use-clue">使用 1 枚線索（剩 ${saved.inventory.clues} 枚）</button>`:""}<label class="field-label" for="puzzle-answer">找回金額</label><input id="puzzle-answer" class="answer-select" type="number" min="0" max="100" inputmode="numeric" placeholder="輸入金額"><button class="button gold" data-action="mini-puzzle-submit">🧩 解開寶箱</button>`;
    }else if(miniSession.id==="price-match"){
      const prices=[15,20,30,35];
      const items=window.MoneyQuestMinigames.priceItems.map(item=>`<button draggable="true" class="price-drag ${miniSession.assignments[item.id]===item.price?"matched":""} ${miniSession.selectedItem===item.id?"is-selected":""}" data-action="mini-select-item" data-id="${item.id}" data-drag-item="${item.id}">${item.icon} ${item.name}<small>${miniSession.assignments[item.id]===item.price?"✅ 已配對":"拖曳或先點選"}</small></button>`).join("");
      const bins=prices.map(price=>`<button class="price-bin" data-action="mini-price" data-price="${price}">🏷️ ${price} 元</button>`).join("");
      play=`<p>把左邊商品拖到正確價格牌；也可點商品，再點價格牌。</p><div class="matching-layout"><div class="price-items">${items}</div><div class="price-bins">${bins}</div></div><p>正確配對 ${miniSession.correct} / 4 · 嘗試 ${miniSession.attempts} 次</p>`;
    }else if(miniSession.id==="budget-split"){
      const fields=[["food","食物",100,220],["living","生活用品",80,150],["fun","娛樂",0,100],["save","儲蓄",150,500]].map(([id,label,min,max])=>`<label class="budget-input-row"><span>${label}<small>建議 ${min}–${max} 枚</small></span><input type="number" data-budget-field="${id}" min="0" max="500" step="10" value="${miniSession.budget[id]}" inputmode="numeric"></label>`).join("");
      const total=Object.values(miniSession.budget).reduce((sum,value)=>sum+value,0);
      play=`<p>將 500 枚金幣分配完，保留儲蓄，也照顧生活需要。</p><div class="budget-mini-form">${fields}</div><div class="mini-total ${total===500?"balanced":""}">合計 ${total} / 500 枚</div><button class="button green" data-action="mini-budget-submit">完成分配</button>`;
    }else if(miniSession.id==="deal-dash"){
      const question=window.MoneyQuestMinigames.deals[miniSession.dealIndex];
      play=question?`<p class="deal-progress">快速挑戰 ${miniSession.dealIndex+1} / ${window.MoneyQuestMinigames.deals.length}</p><div class="deal-question"><h2>${question.prompt}</h2><button class="deal-option" data-action="mini-deal-answer" data-choice="a">${question.a}</button><button class="deal-option" data-action="mini-deal-answer" data-choice="b">${question.b}</button></div><p>答對 ${miniSession.correct} 題；比較折後實付金額，不要只看折扣字樣。</p>`:"<p>挑戰完成！</p>";
    }
    return `<section class="page-heading mini-game-heading"><div><p class="eyebrow">${game.icon} 限時小遊戲</p><h1>${game.name}</h1><p>${game.description}</p></div><div class="mini-clock" id="mini-clock">⏱️ ${miniSession.timeLeft} 秒</div></section><section class="card mini-play-card"><div id="mini-feedback" class="mini-feedback" aria-live="polite">${miniSession.feedback||"準備好了就開始！"}</div>${play}</section><div class="sticky-action"><button class="text-button" data-action="minigames">退出挑戰</button></div>`;
  }

  function renderMiniResult() {
    if(!miniResult)return renderMiniHub();
    const rating=window.MoneyQuestMeta.rating(miniResult.score,miniResult.correct/Math.max(1,miniResult.attempts),miniResult.timeRatio,true);
    return `<section class="result-hero ${miniResult.score>=60?"success":"retry"}"><div class="result-emoji">${miniResult.score>=60?"🎉":"🌱"}</div><p class="eyebrow">${miniResult.name} · 挑戰結果</p><h1>${miniResult.score} <small>/ 100 分</small></h1><p>${miniResult.reward?`獲得 ${miniResult.reward} 枚冒險金幣和 ${miniResult.xp} EXP！`:miniResult.rewardClaimed?"首次獎勵已領取，繼續挑戰自己的最佳成績！":"完成挑戰就能取得獎勵，再試一次吧！"}</p><div class="rating-chip">${rating.grade} 級 · ${rating.message}</div><div class="mini-result-detail">${miniResult.feedback}</div></section><section class="sticky-action"><button class="button primary large" data-action="minigames">回小遊戲廣場</button><button class="button secondary" data-action="inventory">背包與徽章</button><button class="button secondary" data-action="map">回任務地圖</button></section>`;
  }

  function renderInventory() {
    const gems=K.ensure(saved).gemstones;
    const items=[{icon:"🪙",name:"冒險金幣",count:saved.profile.coins,unit:"枚"},{icon:"🎟️",name:"商店優惠券",count:saved.inventory.coupons,unit:"張"},{icon:"🧩",name:"寶箱線索",count:saved.inventory.clues,unit:"枚"},...Object.entries(K.GEMSTONES).map(([id,gem])=>({icon:gem.icon,name:gem.label,count:gems[id],unit:"顆"})),{icon:"💍",name:"已製作首飾",count:K.ensure(saved).jewelry.length,unit:"件"}];
    const badges=window.MoneyQuestMeta.achievementList(saved).map(item=>`<article class="achievement-badge ${item.unlocked?"unlocked":""}"><span>${item.unlocked?item.icon:"🔒"}</span><strong>${item.name}</strong><small>${item.unlocked?`已解鎖 · +${item.reward} 金幣`:"繼續冒險來解鎖"}</small></article>`).join("");
    return `<section class="page-heading"><p class="eyebrow">🎒 冒險者背包</p><h1>物品與成就徽章</h1><p>看看收集到的資源和已完成的學習里程碑。</p></section><section class="inventory-grid">${items.map(item=>`<article class="inventory-item"><span>${item.icon}</span><div><strong>${item.name}</strong><small>${item.count} ${item.unit}</small></div></article>`).join("")}</section><section class="card achievements-panel"><h2>🏅 成就徽章</h2><div class="achievement-grid">${badges}</div></section><div class="sticky-action"><button class="text-button" data-action="map">← 回任務地圖</button><button class="button green" data-action="explore">去島上繼續冒險</button></div>`;
  }

  function renderCastle() {
    if (!(saved.keys.shop && saved.keys.forest)) return renderMap();
    const solved = Boolean(saved.exploration.castleSolved);
    const story = Story.refresh(saved);
    const progress = Math.min(4, saved.exploration.castleProgress || 0);
    const stages = [
      { title:"第一道門：聰明找零", prompt:"你有 100 元，買故事書 35 元和鉛筆盒 25 元，應找回多少元？", answers:[[40,"40 元"],[60,"60 元"],[35,"35 元"]] },
      { title:"第二道門：準備目標", prompt:"露營目標需要 300 元，你已經存下 100 元，還要存多少元？", answers:[[200,"200 元"],[100,"100 元"],[300,"300 元"]] },
      { title:"第三道門：算出市場利潤", prompt:"你用 8 元買一籃莓果，再用 12 元賣出。賣出 3 籃，總共賺多少？", answers:[[12,"12 元"],[24,"24 元"],[36,"36 元"]] },
      { title:"第四道門：蓋房預算", prompt:"地基 35 元、牆壁 40 元、屋頂 25 元。你有 150 元，買齊材料後剩多少？", answers:[[50,"50 元"],[75,"75 元"],[100,"100 元"]] },
      { title:"第五道門：為未來留準備", prompt:"這筆金幣下週要買校外教學用品，哪個安排更合適？", answers:[["safe","先存起來，需要時再取用"],["all-in","全部投入可能大幅波動的投資"]] }
    ];
    const stage = stages[progress];
    const seals = story.seals.map(seal=>`<span class="story-seal ${seal.earned?"earned":""}">${seal.icon}<small>${seal.name}</small></span>`).join("");
    return `<section class="scene-banner castle-scene"><img src="assets/renders/island_map.png" alt="失落寶藏城堡與金幣村"><div><span class="scene-tag">🏰 財富試煉 · ${solved ? "5 / 5 完成" : `${progress+1} / 5`}</span><strong>${solved ? "財富之心等待重燃" : "水晶幼龍星星的五道試煉"}</strong><small>找零、儲蓄、算利潤、蓋房預算與風險判斷，逐關點亮財富之心。</small></div></section><section class="card castle-challenge"><div class="result-emoji">${solved ? "💎" : "🛡️"}</div><h1>${solved ? "冒險成果已解鎖" : stage.title}</h1>${solved ? `<p>五道理財挑戰都完成了。再看看五枚印記，準備重新點亮金幣村的財富之心。</p><div class="story-seal-row">${seals}</div><div class="earned-key">🗝️ KEY 1　🗝️ KEY 2　·　寶箱已開啟</div>${story.allSeals?`<button class="button gold large" data-action="restore-heart">💎 放入五枚印記，點亮財富之心</button>`:`<p class="muted">還差 ${5-saved.story.seals.length} 枚印記。先完成：${story.seals.filter(seal=>!seal.earned).map(seal=>seal.hint).join("、")}</p>`}<button class="button secondary" data-action="show-summary">查看冒險成果</button>` : `<p>${stage.prompt}</p><div class="castle-options">${stage.answers.map(([value,label])=>`<button class="button secondary castle-answer" data-action="castle-answer" data-value="${value}">${label}</button>`).join("")}</div><div id="castle-feedback" aria-live="polite"></div>`}</section><div class="sticky-action"><button class="text-button" data-action="map">← 返回地圖</button></div>`;
  }

  function renderHeart() {
    const story=Story.refresh(saved);
    if(!saved.story.heartRestored)return renderCastle();
    return `<section class="result-hero treasure-open"><div class="result-emoji">💛</div><p class="eyebrow">金幣村 · 最終章</p><h1>財富之心重新發光！</h1><p>村莊的五種力量再次平衡：努力賺取、長期儲蓄、理性消費、妥善規劃，也願意分享。</p><div class="story-seal-row">${story.seals.map(seal=>`<span class="story-seal earned">${seal.icon}<small>${seal.name}</small></span>`).join("")}</div></section><section class="card story-progress-card"><h2>🏡 金幣村恢復繁榮</h2><p>咪咪的商店重新熱鬧，歐爺的銀行有了儲蓄計畫，慢慢的農田長滿蔬果，木木的新房子迎來村民。星星將你封為「財富守護者」。</p><div class="learning-tags"><span>🏅 財富守護者</span><span>🎒 金色冒險背包</span><span>🏰 城堡永久開放</span><span>🌱 自由經營與每日任務</span></div></section><div class="sticky-action"><button class="button gold large" data-action="show-summary">查看冒險成果</button><button class="button primary" data-action="explore">繼續自由經營</button></div>`;
  }

  function showDailyEvent() {
    const existing=saved.exploration.pendingEvent;
    const event=existing?window.MoneyQuestMeta.events.find(item=>item.id===existing):window.MoneyQuestMeta.rollEvent(saved,new Date(),Math.random(),Math.random());
    if(!event){S.saveProfile(saved);return;}
    currentRandomEvent=event.id;
    S.saveProfile(saved);
    const labels={collect:"打開紅包",leave:"留給下一位旅人", "take-coupon":"收下優惠券",help:"幫忙找線索",later:"稍後再說",repair:"支付 5 枚修理",ask:"先問理財導師"};
    const dialog=app.querySelector("#event-dialog");
    if(!dialog)return;
    dialog.innerHTML=`<div class="dialog-portrait">${event.icon}</div><div class="dialog-copy"><span class="eyebrow">✨ 隨機小事件 · ${event.title}</span><p>${event.text}</p><div class="dialog-actions">${event.options.map(choice=>`<button class="button ${choice==="leave"||choice==="later"||choice==="ask"?"secondary":"primary"} small" data-action="event-choice" data-id="${event.id}" data-choice="${choice}">${labels[choice]}</button>`).join("")}</div></div>`;
    dialog.hidden=false;
  }

  function chooseRandomEvent(id,choice) {
    const result=window.MoneyQuestMeta.resolveEvent(saved,id,choice);
    if(!result.ok)return showToast(result.reason,"warn");
    currentRandomEvent="";
    saved.profile.level=Math.floor((saved.profile.xp||0)/100)+1;
    awardAchievements();S.saveProfile(saved);updateStatus();
    const dialog=app.querySelector("#event-dialog");if(dialog)dialog.hidden=true;
    showToast(result.reward,"success");playSound("correct");
  }

  function clearMiniTimer() { if(miniTimer){clearInterval(miniTimer);miniTimer=null;} }
  function startMiniGame(id) {
    const def=window.MoneyQuestMinigames.definitions.find(game=>game.id===id);
    if(!def)return showToast("找不到這個挑戰。","warn");
    const reason=window.MoneyQuestMinigames.lockedReason(saved,def);
    if(reason)return showToast(reason,"warn");
    miniSession=window.MoneyQuestMinigames.begin(id);
    miniResult=null;
    setScreen("mini-game");
    clearMiniTimer();
    miniTimer=setInterval(()=>{
      if(screen!=="mini-game"||!miniSession)return clearMiniTimer();
      miniSession.timeLeft=Math.max(0,miniSession.timeLeft-1);
      const clock=app.querySelector("#mini-clock");if(clock)clock.textContent=`⏱️ ${miniSession.timeLeft} 秒`;
      if(miniSession.timeLeft===0){window.MoneyQuestMinigames.finishByTime(miniSession);finishMiniGame();}
    },1000);
  }
  function finishMiniGame() {
    if(!miniSession)return;
    clearMiniTimer();
    const def=window.MoneyQuestMinigames.definitions.find(game=>game.id===miniSession.id);
    const score=window.MoneyQuestMinigames.evaluate(miniSession);
    saved.miniGames[miniSession.id] ||= { bestScore: null, attempts: 0, rewardClaimed: false };
    const record=saved.miniGames[miniSession.id];
    record.attempts++;
    record.lastScore=score;
    if(record.bestScore==null||score>record.bestScore)record.bestScore=score;
    let reward=0,xp=0;
    const hadReward=record.rewardClaimed;
    if(score>=60&&!record.rewardClaimed){reward=miniSession.id==="coin-rush"?Math.max(15,miniSession.correct*3):12;xp=20;saved.profile.coins+=reward;addExperience(xp);record.rewardClaimed=true;}
    S.saveProfile(saved);updateStatus();playSound(score>=60?"level":"wrong");
    awardAchievements();
    miniResult={id:miniSession.id,name:def.name,score,reward,xp,rewardClaimed:hadReward,correct:miniSession.correct,attempts:miniSession.attempts,timeRatio:miniSession.timeLeft/Math.max(1,def.duration),feedback:miniSession.feedback||`${miniSession.correct} / ${miniSession.attempts} 判斷正確`};
    setScreen("mini-result");
  }
  function updateMiniAfterAction(result) {
    if(!result?.ok)return;
    playSound(result.correct===false?"wrong":"correct");
    if(miniSession?.complete)finishMiniGame();else render();
  }
  function matchMiniPrice(itemId,price) {
    const result=window.MoneyQuestMinigames.matchPrice(miniSession,itemId,price);
    if(!result.ok)return;
    miniSession.selectedItem="";
    miniSession.feedback=result.correct?"配對正確，商品價格記住了！":"這個價格不合，仍可重新選擇商品和價格。";
    updateMiniAfterAction(result);
  }
  function handleMiniMove(dx,dy) {
    const result=window.MoneyQuestMinigames.moveCoin(miniSession,dx,dy);
    if(result.collected)playSound("coin");
    if(result.finished)finishMiniGame();else render();
  }

  let lastPositionSave = 0;
  function saveWorldPosition(position) {
    if (!position) return;
    const prior = saved.exploration.position || { x: 0, z: 10 };
    if (Math.hypot(position.x-prior.x, position.z-prior.z) < .45) return;
    const now = Date.now();
    if (now - lastPositionSave < 1800) return;
    saved.exploration.position = { x: Math.round(position.x*10)/10, z: Math.round(position.z*10)/10 };
    lastPositionSave = now;
    S.saveProfile(saved);
  }

  function addExperience(amount) {
    saved.profile.xp += amount;
    saved.profile.level = Math.floor(saved.profile.xp / 100) + 1;
  }

  function completeCoinScout() {
    const quest = saved.quests.coinScout;
    if (quest?.status !== "active" || quest.rewardClaimed || saved.exploration.collectedCoins.length < 3) return false;
    quest.status = "complete";
    quest.rewardClaimed = true;
    saved.profile.coins += 25;
    addExperience(20);
    window.MoneyQuestNPCs.markQuestComplete(saved, "shopkeeper");
    return true;
  }

  function refreshWorldQuestHud() {
    if (screen !== "world") return;
    const detail=app.querySelector("#quest-detail"),count=app.querySelector("#quest-completed-count"),story=Story.refresh(saved);
    if(jobSession?.id==="recycle"){if(count)count.textContent=jobSession.phase==="return"?`回收分類（${Object.keys(jobSession.collected||{}).length} / ${K.RECYCLABLES.length}）`:`尋找散落垃圾（${Object.keys(jobSession.collected||{}).length} / ${K.RECYCLABLES.length}）`;return;}
    if(detail)detail.textContent=story.chapter.goal;
    if(count){const done=["coinScout","shoppingChallenge","bankerSavings","riskChallenge","townBuild","communityGarden"].filter(id=>saved.quests[id]?.status==="complete").length;count.textContent=`財富印記 ${saved.story.seals.length} / 5　·　已完成 ${done} 項任務`;}
  }

  function acceptCoinQuest() {
    saved.quests.coinScout = { status: "active", target: 3, reward: 25, acceptedAt: Date.now() };
    const completedNow = completeCoinScout();
    S.saveProfile(saved);
    closeNpcDialog();
    refreshWorldQuestHud();
    showToast(completedNow?"任務完成！你先前探索找到的金幣也算數，獎勵已領取。":"任務開始！在島上走動，靠近金幣就能收集。", "success");
  }

  function collectWorldCoin(id, amount) {
    const today=K.dayKey();saved.exploration.coinClaims||={};
    if(saved.exploration.coinClaims[id]===today)return;
    saved.exploration.coinClaims[id]=today;
    if(!saved.exploration.collectedCoins.includes(id))saved.exploration.collectedCoins.push(id);
    saved.profile.coins += amount;
    K.ensure(saved).lastMood = "excited";
    addExperience(5);
    playSound("coin");
    if (completeCoinScout()) {
      showToast("金幣小偵察完成！獲得 25 枚獎勵金幣和 20 EXP。", "success");
      playSound("key");
    } else {
      showToast(`撿到 ${amount} 枚冒險金幣！這枚金幣明天會再次出現。`, "success");
    }
    refreshWorldQuestHud();
    awardAchievements();
    S.saveProfile(saved);
    updateStatus();
  }

  function collectWorldGem(id, type) {
    if(saved.exploration.collectedGems.includes(id))return;
    const result=K.collectGem(saved,type);
    if(!result.ok)return showToast(result.reason,"warn");
    saved.exploration.collectedGems.push(id);addExperience(3);persist();playSound("coin");
    showToast(`撿到${result.gem.label}！帶去河谷工坊加工成首飾吧。`,"success");updateStatus();
  }

  function collectWorldChest(id) {
    if (id !== "island-cache-1" || saved.exploration.openedChests.includes(id)) return;
    saved.exploration.openedChests.push(id);
    saved.profile.coins += 25;
    saved.inventory.clues += 1;
    addExperience(10);
    S.saveProfile(saved); updateStatus(); playSound("chest");
    showToast("隱藏寶箱打開了！獲得 25 枚金幣、1 個提示和 10 EXP。", "success");
  }

  function visitArea(area) {
    if (saved.exploration.visitedAreas.includes(area)) return;
    saved.exploration.visitedAreas.push(area);
    awardAchievements();
    S.saveProfile(saved);
    const labels = { shop: "智慧購物村", kitchen:"料理小屋", recycle:"環保回收站", farm:"蔬果農田", bank:"理財銀行", investment:"投資花園", forest: "理財森林", town: "建設小鎮", jewelry:"河谷寶石工坊", castle: "寶藏城堡", island: "冒險島" };
    showToast(`新發現：${labels[area] || area}！`, "success");
  }

  function enterWorldZone(area) {
    if (area === "shop") return startShopRun();
    if (area === "kitchen") { kingdomTab="cooking"; return setScreen("kingdom"); }
    if (area === "jewelry") { kingdomTab="jewelry"; jewelSession=null; return setScreen("kingdom"); }
    if (area === "recycle") { if(jobSession?.id==="recycle"){if(jobSession.phase==="collect")return showToast(`先找齊垃圾再回來分類（${Object.keys(jobSession.collected||{}).length} / ${K.RECYCLABLES.length}）。`,"info");if(jobSession.phase==="return")jobSession.phase="sort";}kingdomTab="work-recycle";return setScreen("kingdom"); }
    if (area === "courier-workstation") { kingdomTab="work-courier";return setScreen("kingdom"); }
    if (area === "farm") { kingdomTab="farm"; return setScreen("kingdom"); }
    if (area === "bank") { kingdomTab="savings"; return setScreen("kingdom"); }
    if (area === "investment") { kingdomTab="investment"; investmentResult=null; return setScreen("kingdom"); }
    if (area === "town") return setScreen("town");
    if (area === "home") return setScreen("room");
    if (area === "forest") { if(!saved.keys.shop)return showToast("理財森林需要 KEY 1，先完成智慧購物村任務。","warn"); return startForestRun(); }
    if (area === "castle") { if(!(saved.keys.shop&&saved.keys.forest))return showToast("寶藏城堡需要兩把 KEY，先完成兩個理財任務。","warn"); return setScreen("castle"); }
    showToast("在冒險廣場四處走走，看看小地圖上的目的地。","info");
  }

  function updateNearbyPrompt(item) {
    const prompt = app.querySelector("#nearby-prompt");
    const action = app.querySelector("#world-interact");
    const label = item ? item.type === "gate" ? `${item.name}：按 E 查看解鎖條件` : item.type === "area" ? `📍 ${item.name}：按 E ${item.area==="recycle"&&jobSession?.id==="recycle"&&jobSession.phase==="return"?"回站分類回收物":`進入${item.actionLabel||"互動"}`}` : item.type === "chest" ? "🎁 發現隱藏寶箱！按 E 開啟" : item.type === "coin" ? "🪙 閃亮金幣：靠近自動收集，或按 E 收下" : item.type === "gem" ? `💎 ${item.name}：按 E 收集` : item.type === "recycle-pickup" ? `♻️ 發現${item.name}：按 E 撿起` : item.type === "courier-pickup" ? "📦 中央寄貨箱：按 E 取下一件包裹" : item.type === "courier-stop" ? `📮 ${item.name}：按 E 投遞或確認包裹` : `👋 ${item.name}：按 E 對話` : "附近沒有可互動對象，走近島民、物品或地點";
    if (label !== lastNearbyLabel && prompt) prompt.textContent = label;
    if (action) { action.disabled = !item; action.hidden = !item; action.setAttribute("aria-hidden",String(!item)); }
    if (label !== lastNearbyLabel) lastNearbyLabel = label;
  }

  function updateWorldJobHint(text) {
    if(jobSession?.id==="recycle")return;
    const detail=app.querySelector("#quest-detail");
    if(detail&&text!==lastJobHintText){detail.textContent=text;lastJobHintText=text;}
  }

  function showNpcDialog(id) {
    const npc = window.MoneyQuestNPCs?.interact(saved, id);
    if (!npc) return;
    S.saveProfile(saved);
    npcDialogId = id;
    const model = window.MoneyQuestNPCs.dialogue(saved, id);
    const choices = model.options.map((choice) => `<button class="button ${choice.id === "close-dialog" ? "secondary" : "primary"} small" data-action="npc-choice" data-choice="${choice.id}">${choice.label}</button>`).join("") || `<button class="button secondary small" data-action="close-dialog">我知道了</button>`;
    const dialog = app.querySelector("#npc-dialog");
    const portrait = id === "shopkeeper" ? "🦝" : id === "banker" ? "🦉" : id === "guardian" ? "🦥" : id === "architect" ? "🦫" : id === "marketfairy" ? "🧚" : "🐉";
    dialog.innerHTML = `<div class="dialog-portrait" aria-hidden="true">${portrait}<small>${escapeHtml(model.name)}</small></div><div class="dialog-copy"><div class="dialog-speaker"><strong id="npc-dialog-speaker">${escapeHtml(model.name)} <span>正在說話</span></strong><small>${escapeHtml(model.role)}</small></div><p>${model.text}</p><div class="dialog-actions">${choices}</div><small class="dialog-close-hint">按 Esc 或 × 關閉對話</small></div><button class="dialog-close" data-action="close-dialog" aria-label="關閉對話" title="關閉對話（Esc）">×</button>`;
    dialog.hidden = false;
    dialog.closest(".world-frame")?.classList.add("world-talk-mode");
    window.MoneyQuestThreeWorld?.setPaused(true);
  }

  function closeNpcDialog() { const dialog=app.querySelector("#npc-dialog"); if(dialog)dialog.hidden=true; dialog?.closest(".world-frame")?.classList.remove("world-talk-mode"); window.MoneyQuestThreeWorld?.setPaused(false); npcDialogId=""; }
  function setMapOpen(open) { const frame=app.querySelector(".world-frame");if(!frame)return;frame.classList.toggle("map-open",Boolean(open));frame.querySelectorAll('[data-action="toggle-map"]').forEach(button=>button.setAttribute("aria-expanded",String(Boolean(open))));window.MoneyQuestThreeWorld?.setPaused(Boolean(open)); }

  function renderShop() {
    const total=shopTotal(), payable=shopPayable(), remaining=C.shopBudget-payable;
    const classifiedCount=Object.keys(shopRun.classifications||{}).length;
    const rows=C.shopItems.filter(item=>shopRun.cart[item.id]).map(item=>`<div class="cart-row"><span>${item.icon} ${item.name}</span><div class="qty-control"><button class="qty-button" data-action="minus-item" data-id="${item.id}" aria-label="減少${item.name}">−</button><span>${shopRun.cart[item.id]}</span><button class="qty-button" data-action="plus-item" data-id="${item.id}" aria-label="增加${item.name}">＋</button></div><strong>${money(item.price*shopRun.cart[item.id])}</strong></div>`).join("");
    const productCards=C.shopItems.map(item=>`<article class="product-card ${shopRun.cart[item.id]?"selected":""}"><div class="product-icon">${item.icon}</div><h3>${item.name}</h3><span class="need-want ${item.kind}">${item.kind==="need"?"NEED 需要":"WANT 想要"}</span><p>${money(item.price)}</p><button class="button ${shopRun.cart[item.id]?"secondary":"primary"} small" data-action="plus-item" data-id="${item.id}">${shopRun.cart[item.id]?`已選 ${shopRun.cart[item.id]} · 再加＋`:"加入＋"}</button></article>`).join("");
    const cart=`<aside class="card cart-panel"><h2>🧺 我的購物車</h2>${rows||`<p class="empty-cart">先選幾樣商品吧！<br><span>鉛筆、筆記本和水壺是上學用品。</span></p>`}<div class="cart-total"><span>商品總額</span><strong>${money(total)}</strong></div>${shopRun.useCoupon?`<div class="cart-total"><span>優惠券折抵</span><strong>−${money(shopDiscount())}</strong></div>`:""}<div class="cart-total"><span>結帳金額</span><strong>${money(payable)}</strong></div><div class="cart-total remaining ${remaining<50?"low":""}"><span>剩下預算</span><strong>${money(remaining)}</strong></div>${saved.inventory.coupons?`<button class="button secondary small" data-action="toggle-coupon">${shopRun.useCoupon?"取消優惠券":"使用 10 元優惠券"}（${saved.inventory.coupons} 張）</button>`:""}<div class="budget-meter"><progress value="${Math.min(100,payable/C.shopBudget*100)}" max="100" aria-label="預算使用率"></progress></div><button class="button text-button" data-action="clear-cart" ${cartCount()?"":"disabled"}>清空購物車</button></aside>`;
    const answers=total>0?budgetChoices(payable).map(choice=>`<option value="${choice.value}" ${shopRun.budgetChoice===choice.value?"selected":""}>結帳 ${money(choice.total)}，剩下 ${money(choice.remaining)}</option>`).join(""):"";
    const classify=`<div class="classify-grid">${C.shopItems.map(item=>{const chosen=shopRun.classifications?.[item.id];return `<fieldset class="classify-card ${chosen?(chosen===item.kind?"class-correct":"class-incorrect"):""}"><legend><span>${item.icon}</span><strong>${item.name}</strong></legend><p>${item.context}</p><div class="choice-row"><label><input type="radio" name="class-${item.id}" value="need" ${chosen==="need"?"checked":""}><span>✅ 需要</span></label><label><input type="radio" name="class-${item.id}" value="want" ${chosen==="want"?"checked":""}><span>💛 想要</span></label></div>${chosen?`<small class="class-feedback">${chosen===item.kind?"✨ 分類正確！":`💡 這個情境屬於「${item.kind==="need"?"需要":"想要"}」`}</small>`:""}</fieldset>`;}).join("")}</div>`;
    const stepper=`<nav class="shop-stepper" aria-label="購物任務三步驟">${[[1,"選商品",cartCount()?`已選 ${cartCount()} 件`:"準備用品"],[2,"算預算",shopRun.budgetChoice?"已作答":"總額與剩餘"],[3,"做分類",`${classifiedCount} / 6 題`]].map(([step,label,detail])=>`<div class="shop-step ${shopStep===step?"active":""} ${shopStep>step?"done":""}"><span>${shopStep>step?"✓":step}</span><strong>${label}</strong><small>${detail}</small></div>`).join("")}</nav>`;
    let panel="";
    if(shopStep===1)panel=`<section class="shop-stage card"><div class="section-title"><div><p class="eyebrow">第 1 步 · 選上學用品</p><h2>挑選商品，先顧需要</h2></div><span class="score-chip">預算 200 元</span></div><p>綠色是需要，黃色是想要。選幾樣商品放進購物車，總額不能超過 200 元。</p><div class="shop-layout"><section class="shop-products"><div class="product-grid">${productCards}</div></section>${cart}</div><div class="shop-stage-actions"><button class="button primary large" data-action="shop-step-next">下一步：算一算 ➜</button><button class="text-button" data-action="map">返回地圖</button></div></section>`;
    if(shopStep===2)panel=`<section class="shop-stage card"><div class="section-title"><div><p class="eyebrow">第 2 步 · 結帳前算一算</p><h2>總共花多少？還剩多少？</h2></div><span class="score-chip">最多 65 分</span></div><div class="budget-recap"><span>🧺 購物車合計</span><strong>${money(payable)}</strong><span>🪙 原有預算</span><strong>${money(C.shopBudget)}</strong></div><label class="field-label" for="budget-answer">選出剩下的金額</label><select id="budget-answer" class="answer-select" ${total?"":"disabled"}><option value="">${total?"想好再選答案":"先回上一步選商品"}</option>${answers}</select><p class="kid-hint">提示：用 200 元減掉購物車金額，就是剩下的預算。</p><div class="shop-stage-actions"><button class="button secondary" data-action="shop-step-prev">← 回去改商品</button><button class="button primary large" data-action="shop-step-next">下一步：分需要和想要 ➜</button></div></section>`;
    if(shopStep===3)panel=`<section class="shop-stage card"><div class="section-title"><div><p class="eyebrow">第 3 步 · 需要還是想要？</p><h2>讀情境，幫商品分類</h2></div><span class="score-chip">${classifiedCount} / 6 題</span></div><p>「需要」是現在生活或上課用得到；「想要」是喜歡，但可以等一等。</p>${classify}<div class="shop-stage-actions"><button class="button secondary" data-action="shop-step-prev">← 回去看預算</button><button class="button green large" data-action="submit-shop">完成任務並計分 ✨</button><button class="text-button" data-action="map">返回地圖</button></div></section>`;
    return `<div class="shop-page"><section class="scene-banner shop-scene"><img src="assets/renders/shopping_village.png" alt="低多邊形超市、貨架與商品場景"><div><span class="scene-tag">🛍️ 商店任務</span><strong>三步完成聰明購物</strong><small>選商品 → 算預算 → 分需要和想要</small></div></section><section class="page-heading level-heading"><div><p class="eyebrow">關卡 1 · 🏘️ 智慧購物村</p><h1>購物要聰明，預算要剛好！</h1><p>準備上學用品，完成三步任務並拿到 70 分，就能取得 KEY 1。</p></div><div class="budget-bubble"><small>購物預算</small><strong>🪙 200 元</strong></div></section>${stepper}<p class="run-save-note">💾 未完成的任務會自動保存，可離開後再繼續。</p>${panel}</div>`;
  }

  function budgetChoices(total) {
    const pairs = [
      [total, C.shopBudget - total],
      [total + 10, C.shopBudget - total - 10],
      [Math.max(0, total - 10), Math.min(C.shopBudget, C.shopBudget - total + 10)],
      [total + 20, C.shopBudget - total - 20]
    ];
    const unique = new Map();
    pairs.forEach(([sum, rest]) => {
      if (sum >= 0 && rest >= 0 && sum + rest === C.shopBudget) unique.set(`${sum}/${rest}`, { total: sum, remaining: rest, value: `${sum}/${rest}` });
    });
    return [...unique.values()].sort((a, b) => (a.value === `${total}/${C.shopBudget - total}` ? -1 : b.value === `${total}/${C.shopBudget - total}` ? 1 : a.total - b.total));
  }

  function renderResultHeader(level, score, passed) {
    return `<section class="result-hero ${passed ? "success" : "retry"}"><div class="result-emoji">${passed ? "🎉" : "🌱"}</div><p class="eyebrow">${level === "shop" ? "智慧購物村" : "理財森林"} · 本次成績</p><h1>${score} <small>/ 100 分</small></h1><p>${passed ? "太棒了！你完成任務並取得 KEY！" : "再試一次，你已經更接近目標了！"}</p>${passed ? `<div class="earned-key">🗝️ ${level === "shop" ? "KEY 1" : "KEY 2"} 已收入背包</div>` : `<div class="pass-hint">通過需要 70 分，看看下面的回饋再挑戰一次。</div>`}</section>`;
  }

  function renderShopResult() {
    const r = shopRun.result;
    if (!r) return renderMap();
    const passed = r.score >= 70;
    return `${renderResultHeader("shop", r.score, passed)}<section class="card feedback-card"><h2>🧠 這次學到了什麼？</h2><div class="feedback-list"><p>${r.needCount === 3 ? "✅" : "💡"} 你選了 ${r.needCount} / 3 樣上學必需品。</p><p>${r.budgetCorrect ? "✅" : "💡"} 購物車總額是 ${money(r.total)}，剩下 ${money(C.shopBudget - r.total)}。</p><p>${r.categoryCorrect === 6 ? "✅" : "💡"} 需要／想要分類答對 ${r.categoryCorrect} / 6 題。需要和想要會依照當下情境改變。</p></div><p class="muted">本次答對 ${r.correct} / 10 個判斷項目（${Math.round((r.correct / 10) * 100)}%）。</p></section><div class="sticky-action">${passed ? `<button class="button green large" data-action="map">回地圖，解鎖理財森林 ➜</button>` : `<button class="button primary large" data-action="retry-shop">再試一次</button>`}<button class="text-button" data-action="map">返回地圖</button></div>`;
  }

  function renderForest() {
    const allocation=forestRun.spend+forestRun.save+forestRun.invest,left=C.forestBudget-allocation;
    const category=(id,title,icon,hint)=>`<div class="allocation-row"><div class="allocation-title"><span>${icon}</span><div><strong>${title}</strong><small>${hint}</small></div></div><div class="qty-control"><button class="qty-button" data-action="allocation-minus" data-id="${id}" aria-label="減少${title}" ${forestRun[id]<=0?"disabled":""}>−</button><strong>${money(forestRun[id])}</strong><button class="qty-button" data-action="allocation-plus" data-id="${id}" aria-label="增加${title}" ${left<25?"disabled":""}>＋</button></div></div>`;
    const answers=C.forestQuestions.map((q,index)=>`<fieldset class="question-card"><legend><span class="question-number">${index+1}</span>${q.prompt}</legend><div class="answer-list">${q.answers.map((answer,i)=>`<label class="answer-option"><input type="radio" name="q-${q.id}" value="${i}" ${String(forestRun.answers[q.id])===String(i)?"checked":""}><span>${escapeHtml(answer)}</span></label>`).join("")}</div>${forestRun.answers[q.id]!=null?`<div class="instant-feedback ${Number(forestRun.answers[q.id])===q.correct?"correct":"incorrect"}">${Number(forestRun.answers[q.id])===q.correct?"✅ 答對了！":"💡 再記住這個觀念："} ${q.explain}</div>`:""}</fieldset>`).join("");
    const stepper=`<nav class="shop-stepper forest-stepper" aria-label="理財森林兩步驟"><div class="shop-step ${forestStep===1?"active":""} ${forestStep>1?"done":""}"><span>${forestStep>1?"✓":"1"}</span><strong>分配 500 元</strong><small>${allocation===C.forestBudget?"已分配完成":`還差 ${money(left)}`}</small></div><div class="shop-step ${forestStep===2?"active":""}"><span>2</span><strong>回答 3 題</strong><small>${Object.keys(forestRun.answers).length} / 3 題</small></div></nav>`;
    let panel="";
    if(forestStep===1)panel=`<section class="card allocation-card forest-stage"><div class="section-title"><div><p class="eyebrow">第 1 步 · 分配金幣</p><h2>先安排你的 500 元</h2></div><span class="score-chip">最多 40 分</span></div><p>準備校外教學、存一筆未來目標，也可少量認識模擬投資。按 ＋／− 每次調整 25 元。</p><div class="allocation-rules"><span>🚌 消費建議 150–250 元</span><span>🐷 儲蓄至少 150 元</span><span>🌱 投資最多 200 元</span></div><div class="allocation-list">${category("spend","消費","🚌","準備校外教學用品")}${category("save","儲蓄","🐷","為未來目標存錢")}${category("invest","模擬投資","🌱","結果可能增加，也可能減少")}</div><div class="allocation-total ${left===0?"balanced":"unbalanced"}"><span>${left===0?"✅":"🪙"} 已分配 ${money(allocation)}</span><strong>${left===0?"剛剛好！":`還有 ${money(left)} 尚未安排`}</strong></div><div id="scenario-preview" class="scenario-preview">${renderScenarioPreview()}</div><div class="shop-stage-actions"><button class="button green large" data-action="forest-step-next">下一步：回答理財題 ➜</button><button class="text-button" data-action="map">返回地圖</button></div></section>`;
    if(forestStep===2)panel=`<section class="card quiz-card forest-stage"><div class="section-title"><div><p class="eyebrow">第 2 步 · 理財小測驗</p><h2>森林守護者的 3 道問題</h2></div><span class="score-chip">${Object.keys(forestRun.answers).length} / 3 · 最多 60 分</span></div><p>選一個你認為最合適的答案。每題作答後會看到說明，錯了也能學會喔。</p><div class="forest-allocation-summary">你安排了：🚌 消費 ${money(forestRun.spend)}　🐷 儲蓄 ${money(forestRun.save)}　🌱 模擬投資 ${money(forestRun.invest)}</div><div class="question-list">${answers}</div><div class="shop-stage-actions"><button class="button secondary" data-action="forest-step-prev">← 回去調整金幣</button><button class="button green large" data-action="submit-forest" ${allocation===C.forestBudget&&Object.keys(forestRun.answers).length===3?"":"disabled"}>完成第二關並計分 ✨</button><button class="text-button" data-action="map">返回地圖</button></div></section>`;
    return `<div class="forest-page"><section class="scene-banner forest-scene"><img src="assets/renders/finance_forest.png" alt="低多邊形理財森林、儲蓄銀行與金幣樹"><div><span class="scene-tag">🌲 森林任務</span><strong>為今天和未來分配金幣</strong><small>先安排用途，再回答 3 道題。</small></div></section><section class="page-heading level-heading"><div><p class="eyebrow">關卡 2 · 🌲 理財森林</p><h1>安排金幣，照顧未來的自己</h1><p>照順序完成兩步任務，達 70 分就能取得 KEY 2。</p></div><div class="budget-bubble forest-bubble"><small>森林金幣</small><strong>🪙 500 元</strong></div></section>${stepper}<p class="run-save-note">💾 未完成的任務會自動保存，可離開後再繼續。</p>${panel}</div>`;
  }

  function renderScenarioPreview() {
    const { spend, save, invest } = forestRun;
    let investText = invest === 0 ? "這次沒有投入模擬投資，金幣不會受到市場變動影響。" : `如果模擬果園上漲 20%，${money(invest)} 會變成 ${money(invest * 1.2)}；如果下跌 20%，可能只剩 ${money(invest * 0.8)}。兩種情況都可能發生。`;
    return `<strong>🔎 你的情境預覽</strong><div class="scenario-grid"><p>🚌 消費 ${money(spend)}：${spend < 150 ? "校外教學用品可能不夠。" : spend > 250 ? "花費偏多，未來目標可用的錢變少。" : "可以準備校外教學用品。"}</p><p>🐷 儲蓄 ${money(save)}：${save < 150 ? "離儲蓄目標還差一些。" : "已達到這次設定的儲蓄目標。"}</p><p>🌱 模擬投資 ${money(invest)}：${investText}</p></div>`;
  }

  function renderForestResult() {
    const r = forestRun.result;
    if (!r) return renderMap();
    const passed = r.score >= 70;
    return `${renderResultHeader("forest", r.score, passed)}<section class="card feedback-card"><h2>🌲 你的理財回顧</h2><div class="feedback-list"><p>${r.spendOk ? "✅" : "💡"} 消費 ${money(r.spend)}：${r.spendOk ? "足夠準備校外教學用品，也保留了其他用途的金幣。" : r.spend < 150 ? "用品預算不足，記得先照顧必要花費。" : "花費偏多，可以想想有沒有需要留下更多金幣。"}</p><p>${r.saveOk ? "✅" : "💡"} 儲蓄 ${money(r.save)}：${r.saveOk ? "達到這次的儲蓄目標。" : "試著先為未來目標保留一筆錢。"}</p><p>${r.investOk ? "✅" : "💡"} 模擬投資 ${money(r.invest)}：${r.invest > 0 ? `可能範圍約 ${money(r.invest * 0.8)}–${money(r.invest * 1.2)}；投資結果不保證。` : "你選擇不投入，沒有承擔這次模擬的市場變動。"}</p></div><h3>三道題目回顧</h3><div class="feedback-list">${C.forestQuestions.map((q, i) => `<p>${r.answers[q.id] === q.correct ? "✅" : "💡"} 第 ${i + 1} 題：${q.explain}</p>`).join("")}</div><p class="muted">本次答對 ${r.correct} / 3 道知識題（${Math.round((r.correct / 3) * 100)}%）。</p></section><div class="sticky-action">${passed ? `<button class="button gold large" data-action="map">回地圖，查看最終寶箱 ➜</button>` : `<button class="button green large" data-action="retry-forest">再試一次</button>`}<button class="text-button" data-action="map">返回地圖</button></div>`;
  }

  function renderSummary() {
    const shop = saved.bestScores.shop || 0;
    const forest = saved.bestScores.forest || 0;
    const correct = (saved.accuracy.shop.correct || 0) + (saved.accuracy.forest.correct || 0);
    const total = (saved.accuracy.shop.total || 0) + (saved.accuracy.forest.total || 0);
    const rate = total ? Math.round((correct / total) * 100) : 0;
    const completed = Number(saved.keys.shop) + Number(saved.keys.forest);
    const rating=window.MoneyQuestMeta.rating(totalScore()/2,total?correct/total:0,1,completed===2);
    const note = totalScore() >= 170 ? "你很會安排預算，也懂得為未來做準備！" : totalScore() >= 140 ? "你已經學會幾個重要理財方法，繼續練習會更熟練！" : "每次嘗試都會進步。記得先照顧需要，再為目標慢慢存錢！";
    return `<section class="result-hero treasure-open"><img class="treasure-art" src="assets/renders/treasure_open.png" alt="冒險島已開啟的寶箱"><div class="result-emoji">🎁</div><p class="eyebrow">Money Quest · 冒險完成</p><h1>寶箱打開了！</h1><p>你完成了 ${completed} / 2 個理財任務</p><div class="earned-key">${saved.keys.shop ? "🗝️ KEY 1" : "🔒 KEY 1"}　${saved.keys.forest ? "🗝️ KEY 2" : "🔒 KEY 2"}</div></section>
      <section class="card summary-card"><h2>🏆 冒險成果</h2><div class="score-summary"><div><span>智慧購物村</span><strong>${shop} <small>/ 100</small></strong><em>${saved.keys.shop ? "✅ 已通過" : "尚未通過"}</em></div><div><span>理財森林</span><strong>${forest} <small>/ 100</small></strong><em>${saved.keys.forest ? "✅ 已通過" : "尚未通過"}</em></div><div class="total-score"><span>總分</span><strong>${shop + forest} <small>/ 200</small></strong><em>答題正確率 ${rate}% (${correct}/${total})</em><em class="rating-chip">${rating.grade} 級 · ${rating.message}</em></div></div><div class="learning-note"><span>🌟</span><div><strong>你的理財能力</strong><p>${note}</p></div></div><div class="learning-tags"><span>🧮 預算規劃</span><span>🛍️ 分辨需要與想要</span><span>🐷 儲蓄目標</span><span>🌱 認識風險</span></div></section><div class="sticky-action"><button class="button primary large" data-action="replay">🔄 重新遊玩</button><button class="button secondary" data-action="inventory">查看徽章</button><button class="button secondary" data-action="map">回冒險地圖</button></div>`;
  }

  function submitShop() {
    const total = shopPayable();
    if (!cartCount()) return showToast("先從商店選擇商品，再完成任務喔！", "warn");
    const choice = shopRun.budgetChoice || document.getElementById("budget-answer")?.value || "";
    if (!choice) return showToast("請先選出你計算的總額和剩餘預算。", "warn");
    const classifications = {};
    let classCount = 0;
    C.shopItems.forEach((item) => {
      const selected = document.querySelector(`input[name="class-${item.id}"]:checked`);
      if (!selected) return;
      classifications[item.id] = selected.value;
      if (selected.value === item.kind) classCount += 1;
    });
    if (Object.keys(classifications).length !== C.shopItems.length) return showToast("請把 6 種商品都分成需要或想要。", "warn");
    const needCount = C.shopItems.filter((item) => item.kind === "need" && (shopRun.cart[item.id] || 0) > 0).length;
    const budgetCorrect = choice === `${total}/${C.shopBudget - total}`;
    const planningPoints = needCount === 3 && total <= C.shopBudget ? 20 : 0;
    const score = Math.min(100, Math.round(needCount * 10 + planningPoints + (budgetCorrect ? 15 : 0) + (35 * classCount / C.shopItems.length)));
    const correct = needCount + Number(budgetCorrect) + classCount;
    const result = { score, total, grossTotal: shopTotal(), discount: shopDiscount(), needCount, budgetCorrect, categoryCorrect: classCount, correct, passed: score >= 70 };
    const previous = saved.bestScores.shop;
    saved.attempts.shop += 1;
    if (previous == null || score >= previous) {
      saved.bestScores.shop = score;
      saved.accuracy.shop = { correct, total: 10 };
    }
    if (score >= 70) {
      saved.keys.shop = true;
      K.unlockRegion(saved, "bank"); K.unlockRegion(saved, "forest");
      if (!saved.rewards.shopCoins) { saved.profile.coins += 60; addExperience(25); saved.rewards.shopCoins = true; }
      if (saved.quests.shoppingChallenge?.status === "active") { saved.quests.shoppingChallenge.status = "complete"; saved.quests.shoppingChallenge.rewardClaimed = true; }
    }
    window.MoneyQuestNPCs.recordResult(saved, "shop", result);
    if(shopRun.useCoupon&&saved.inventory.coupons>0)saved.inventory.coupons--;
    persist();
    shopRun.classifications = classifications;
    shopRun.result = result;
    saveRunDrafts();
    setScreen("shop-result");
  }

  function submitForest() {
    const allocation = forestRun.spend + forestRun.save + forestRun.invest;
    if (allocation !== C.forestBudget) return showToast(`請把金幣分配到剛好 500 元，還差 ${money(C.forestBudget - allocation)}。`, "warn");
    if (Object.keys(forestRun.answers).length !== 3) return showToast("請完成全部 3 道理財知識題。", "warn");
    const correct = C.forestQuestions.filter((q) => Number(forestRun.answers[q.id]) === q.correct).length;
    const spendOk = forestRun.spend >= 150 && forestRun.spend <= 250;
    const saveOk = forestRun.save >= 150;
    const investOk = forestRun.invest <= 200;
    const allocationPoints = (spendOk ? 14 : 0) + (saveOk ? 16 : 0) + (investOk ? 10 : 0);
    const score = allocationPoints + correct * 20;
    const result = { score, correct, spend: forestRun.spend, save: forestRun.save, invest: forestRun.invest, spendOk, saveOk, investOk, answers: { ...forestRun.answers } };
    const previous = saved.bestScores.forest;
    saved.attempts.forest += 1;
    if (previous == null || score >= previous) {
      saved.bestScores.forest = score;
      saved.accuracy.forest = { correct, total: 3 };
    }
    if (score >= 70) {
      saved.keys.forest = true;
      K.unlockRegion(saved, "castle");
      if (!saved.rewards.forestCoins) { saved.profile.coins += 80; addExperience(30); saved.rewards.forestCoins = true; }
      ["bankerSavings", "riskChallenge"].forEach((id) => { if (saved.quests[id]?.status === "active") { saved.quests[id].status = "complete"; saved.quests[id].rewardClaimed = true; } });
    }
    window.MoneyQuestNPCs.recordResult(saved, "forest", result);
    persist();
    forestRun.result = result;
    saveRunDrafts();
    setScreen("forest-result");
  }

  function replay() {
    if (!window.confirm("重新遊玩會清除目前分數和已取得的 KEY。確定重新開始嗎？")) return;
    saved = S.clear();
    shopRun = { cart: {}, budgetChoice: "", classifications: {}, useCoupon: false };
    shopStep = 1;
    forestRun = { spend: 0, save: 0, invest: 0, answers: {} };
    forestStep = 1;
    try { localStorage.removeItem("moneyQuestRunDraftV1"); } catch (_) { /* optional draft cleanup */ }
    setScreen("home");
  }

  app.addEventListener("input", (event) => {
    if (event.target.matches("#hero-name, #hero-color")) updateCharacterPreview();
    if(event.target.id==="business-price"&&businessSession){
      businessSession.price=Number(event.target.value);
      const order=businessSession.orders[businessSession.index],quote=K.quoteShopOrder(businessSession,order),margin=businessSession.price-quote.ingredientsCost;
      const value=app.querySelector("#business-price-value"),preview=app.querySelector("#business-margin"),reaction=app.querySelector("#business-customer-reaction");
      if(value)value.textContent=money(businessSession.price);if(preview){preview.textContent=`${margin<0?"− ":"+ "}${money(Math.abs(margin))}`;preview.classList.toggle("loss",margin<0);}if(reaction)reaction.textContent=margin<0?"⚠️ 售價低於食材成本，成交可能會虧損。":"客人準備好了，報價後看看他會不會接受。";
    }
  });

  app.addEventListener("change", (event) => {
    const target = event.target;
    if (target.name === "character-color") {
      const picker = app.querySelector("#hero-color");
      if (picker) picker.value = target.value;
      updateCharacterPreview();
    }
    if (["character-gender", "character-look"].includes(target.name)) updateCharacterPreview();
    if (target.dataset.budgetField && miniSession?.id === "budget-split") {
      window.MoneyQuestMinigames.setBudget(miniSession,target.dataset.budgetField,target.value);
      const total=Object.values(miniSession.budget).reduce((sum,value)=>sum+value,0);
      const totalEl=app.querySelector(".mini-total");
      if(totalEl){totalEl.textContent=`合計 ${total} / 500 枚`;totalEl.classList.toggle("balanced",total===500);}
    }
    if (target.id === "budget-answer") { shopRun.budgetChoice=target.value;saveRunDrafts(); }
    if (target.name?.startsWith("class-")) {
      shopRun.classifications ||= {};
      shopRun.classifications[target.name.slice(6)] = target.value;
      saveRunDrafts();
      const item = C.shopItems.find((entry) => entry.id === target.name.slice(6));
      playSound(item && item.kind === target.value ? "correct" : "wrong");
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
    }
    const qMatch = target.name?.match(/^q-(.+)$/);
    if (qMatch) {
      forestRun.answers[qMatch[1]] = Number(target.value);
      saveRunDrafts();
      const question = C.forestQuestions.find((entry) => entry.id === qMatch[1]);
      playSound(question && Number(target.value) === question.correct ? "correct" : "wrong");
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
    }
  });

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    const id = button.dataset.id;
    if (action === "toggle-sound") {
      soundEnabled = !soundEnabled; S.setMuted(!soundEnabled); updateStatus();
      if (soundEnabled) playSound("click");
      return;
    }
    playSound(action === "open-chest" ? "chest" : action === "plus-item" ? "coin" : "click");
    if (action === "start") { lastNearbyLabel = ""; characterEditMode = false; return setScreen(saved.player.created ? "world" : "character"); }
    if (action === "story-log") return setScreen("story");
    if (action === "continue-story") return setScreen(saved.player.created ? "world" : "character");
    if (action === "dismiss-tutorial") { saved.exploration.tutorialComplete = true; persist(); button.closest(".world-tutorial")?.remove(); return; }
    if (action === "customize-character") { characterEditMode = true; return setScreen("character"); }
    if (action === "cancel-character") { characterEditMode = false; return setScreen("world"); }
    if (action === "create-character") {
      const firstCreation = !saved.player.created;
      saved.player.name = String(app.querySelector("#hero-name")?.value || "小金").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0,16) || "小金";
      const picked = app.querySelector("#hero-color")?.value || app.querySelector('input[name="character-color"]:checked')?.value;
      saved.player.color = /^#[0-9a-fA-F]{6}$/.test(picked) ? picked : "#f4bd45";
      const gender = app.querySelector('input[name="character-gender"]:checked')?.value || "unspecified";
      saved.player.gender = ["boy", "girl", "unspecified"].includes(gender) ? gender : "unspecified";
      const look = app.querySelector('input[name="character-look"]:checked')?.value || "explorer";
      saved.player.look = ["explorer", "farmer", "classic"].includes(look) ? look : "explorer";
      saved.player.created = true;
      saved.kingdom.character = { name: saved.player.name, color: saved.player.color, gender: saved.player.gender, look: saved.player.look };
      if (firstCreation && !saved.story.prologueRewardClaimed) {
        saved.profile.coins += 100;
        saved.kingdom.ownedOutfits = [...new Set([...(saved.kingdom.ownedOutfits || []), "leaf-pack"] )];
        saved.kingdom.equipped.bag = "leaf-pack";
        saved.story.prologueRewardClaimed = true;
        saved.quests.prologue = { status: "complete", rewardClaimed: true, completedAt: Date.now() };
      }
      characterEditMode = false;
      persist(); playSound("level"); showToast(firstCreation ? `歡迎來到金幣村，${saved.player.name}！序章獎勵：100 金幣、冒險背包與村莊地圖。` : `歡迎回來，${saved.player.name}！冒險進度已為你保存。`,"success"); return setScreen(firstCreation?"story":"world");
    }
    if (action === "explore") { lastNearbyLabel = ""; return setScreen("world"); }
    if (action === "world-interact") { window.MoneyQuestThreeWorld?.interact(); return; }
    if (action === "world-jump") { window.MoneyQuestThreeWorld?.jump(); return; }
    if (action === "world-sprint") { sprintEnabled=!sprintEnabled;window.MoneyQuestThreeWorld?.setSprinting(sprintEnabled);button.setAttribute("aria-pressed",String(sprintEnabled));button.textContent=sprintEnabled?"🏃 停止跑步":"🏃 跑步";return; }
    if (action === "toggle-map") { const opening=!app.querySelector(".world-frame")?.classList.contains("map-open");if(opening){closeNpcDialog();const eventDialog=app.querySelector("#event-dialog");if(eventDialog)eventDialog.hidden=true;window.MoneyQuestThreeWorld?.setMapZoom(0);}setMapOpen(opening);return; }
    if (action === "world-navigate") { if(!window.MoneyQuestThreeWorld?.navigateTo(id))showToast("找不到這個地點，請稍後再試。","warn");else {if(app.querySelector(".world-frame")?.classList.contains("map-open"))setMapOpen(false);showToast("已設定目的地，跟著小地圖前進！","success");}return; }
    if (action === "work-route") { pendingWorldNavigation=id; return setScreen("world"); }
    if (action === "quest-navigate") { pendingWorldNavigation=id; return setScreen("world"); }
    if (action === "inventory") return setScreen("inventory");
    if (action === "event-choice") return chooseRandomEvent(id,button.dataset.choice);
    if (action === "close-dialog") { closeNpcDialog(); return; }
    if (action === "npc-choice") {
      const choice = button.dataset.choice;
      if (choice === "close-dialog") { closeNpcDialog(); return; }
      if (choice === "accept-coin-quest") return acceptCoinQuest();
      if (npcDialogId === "guardian" && choice === "restore-garden") {
        const result=Story.donate(saved,20);
        if(!result.ok)return showToast(result.reason,"warn");
        saved.quests.communityGarden={status:"complete",rewardClaimed:true,completedAt:Date.now()};
        window.MoneyQuestNPCs.choose(saved,npcDialogId,choice);persist();playSound("level");
        showToast("慢慢和村民一起修復花園！你用 20 金幣幫助了整個金幣村。","success");
        const model=window.MoneyQuestNPCs.dialogue(saved,"guardian"),text=app.querySelector("#npc-dialog .dialog-copy p");if(text)text.textContent="慢慢：「謝謝你願意分享資源！花園裡的小苗都重新長起來了。」";
        return;
      }
      if (npcDialogId === "marketfairy" && choice === "market-fairy-gift") {
        if (saved.quests.marketFairy?.rewardClaimed) { closeNpcDialog(); return showToast("市場精靈已經送過小禮物了，明天再來聽市場提示。","info"); }
        if (!saved.kingdom.completedTasks.length) { closeNpcDialog(); return showToast("先完成一份工作，再回來找市場精靈吧。","warn"); }
        if (!window.MoneyQuestNPCs.choose(saved,npcDialogId,choice)) { closeNpcDialog(); return; }
        saved.quests.marketFairy = { status: "complete", rewardClaimed: true, completedAt: Date.now() };
        saved.profile.coins += 15; saved.inventory.clues += 1; K.ensure(saved).lastMood = "excited";
        window.MoneyQuestNPCs.markQuestComplete(saved,"marketfairy"); persist(); playSound("key");
        showToast("找到隱藏市場精靈！獲得 15 枚金幣和 1 張解謎提示。","success");
        closeNpcDialog();
        return;
      }
      if (!window.MoneyQuestNPCs.choose(saved,npcDialogId,choice)) return;
      S.saveProfile(saved);
      if (choice === "accept-shopping-challenge") { npcDialogId=""; return startShopRun(); }
      if (choice === "accept-savings-task" || choice === "accept-risk-task") {
        if (!saved.keys.shop) { showToast("先通過購物村取得 KEY 1，才能進入理財森林。", "warn"); return; }
        npcDialogId=""; return startForestRun();
      }
      if (choice === "open-town") { npcDialogId=""; return setScreen("town"); }
      if (choice === "open-castle") {
        if (!(saved.keys.shop && saved.keys.forest)) { showToast("收集兩把 KEY 才能前往寶藏城堡。", "warn"); return; }
        npcDialogId=""; return setScreen("castle");
      }
      const model=window.MoneyQuestNPCs.dialogue(saved,npcDialogId);
      const text=app.querySelector("#npc-dialog .dialog-copy p"); if(text)text.textContent=model.text;
      playSound("correct");
      return;
    }
    if (action === "accept-coin-quest") return acceptCoinQuest();
    if (action === "toggle-help") { helpOpen = !helpOpen; return render(); }
    if (action === "home") return setScreen("home");
    if (action === "map") return setScreen("map");
    if (action === "town") return setScreen("town");
    if (action === "kingdom") { kingdomTab="jobs"; K.ensure(saved); return setScreen("kingdom"); }
    if (action === "quest-log") return setScreen("quest-log");
    if (action === "kingdom-tab") { kingdomTab=id; K.rollMarket(saved); persist(); return render(); }
    if (action === "return-cooking") { kingdomTab="cooking"; return setScreen("kingdom"); }
    if (action === "simulate-investment") {
      const plants={sunflower:{label:"向陽花田",swing:10},orchard:{label:"果樹園",swing:25},crystal:{label:"水晶藤架",swing:40}},plant=plants[id];
      if(!plant)return showToast("找不到這種模擬投資植物。","warn");
      const change=(Math.random()<.5?-1:1)*plant.swing,entry={day:K.dayKey(),plantId:id,change};
      const k=K.ensure(saved);k.investmentLog=[...(k.investmentLog||[]),entry].slice(-30);investmentResult={...entry,label:plant.label,value:100+change};persist();playSound(change>=0?"coin":"wrong");return render();
    }
    if (action === "garden-plant") { const result=K.plantCrop(saved,button.dataset.plot,id);if(!result.ok)return showToast(result.reason,"warn");persist();playSound("correct");showToast(`種下${result.crop.label}，種子成本 ${result.cost} 枚。記得來澆水看看！`,`success`);return render(); }
    if (action === "garden-water") { const result=K.waterCrop(saved,button.dataset.plot);if(!result.ok)return showToast(result.reason,"warn");persist();playSound("click");showToast(`澆水完成！${result.crop.label}會提早成熟。`,`success`);return render(); }
    if (action === "garden-harvest") { const result=K.harvestCrop(saved,button.dataset.plot);if(!result.ok)return showToast(result.reason,"warn");persist();playSound("coin");showToast(`收成 ${result.quantity} 個${result.crop.label}！查看今天市價，再決定何時出售。`,`success`);return render(); }
    if (action === "start-jewelry") {
      const gemId=app.querySelector("#jewel-gem")?.value,designId=app.querySelector("#jewel-design")?.value,gem=K.GEMSTONES[gemId],design=K.JEWELRY_DESIGNS[designId];
      if(!gem||!design)return showToast("先選一種寶石和首飾款式。","warn");
      if(K.ensure(saved).gemstones[gemId]<1)return showToast("背包沒有這種寶石，沿河岸找發光寶石吧。","warn");
      if(saved.profile.coins<design.settingCost)return showToast(`還差 ${design.settingCost-saved.profile.coins} 枚金幣準備鑲座。先去打工吧。`,"warn");
      jewelSession={gemId,designId,step:0,feedback:"從清洗開始，依序完成四個加工動作。"};return render();
    }
    if (action === "jewel-process") {
      if(!jewelSession)return;
      const step=Number(button.dataset.step);
      if(step!==jewelSession.step){jewelSession.feedback="工具要照順序使用，先完成目前亮起來的步驟。";return render();}
      jewelSession.step++;playSound("correct");
      if(jewelSession.step<4){jewelSession.feedback=["寶石洗乾淨了！下一步切磨形狀。","切磨完成，接著把表面拋光。","寶石亮晶晶了！最後裝上鑲座。"][step];return render();}
      const result=K.craftJewelry(saved,jewelSession.gemId,jewelSession.designId,jewelSession.step);jewelSession=null;
      if(!result.ok)return showToast(result.reason,"warn");
      persist();playSound("level");showToast(`製作完成！售價 ${result.item.salePrice} 元，鑲座成本 ${result.item.settingCost} 元；出售可得毛利 ${result.profitIfSold} 元。`,"success");return render();
    }
    if (action === "cancel-jewelry") { jewelSession=null;return render(); }
    if (action === "start-cooking") { if(!K.RECIPES[id])return showToast("找不到這道料理。","warn");if(cookingSession)return showToast("先完成或取消目前的料理。","warn");cookingSession={recipeId:id,phase:"prep",step:0,feedback:"先看購買清單，備齊食材後再進廚房。"};cookingNotice="";kingdomTab="cooking";return render(); }
    if (action === "add-cooking-ingredient") { if(!cookingSession||cookingSession.phase!=="cook"||cookingSession.step>=0)return;const r=K.RECIPES[cookingSession.recipeId],g=button.dataset.id,q=r.inputs[g],item=K.GOODS[g];if(!q||!item)return;cookingSession.added||={};const n=cookingSession.added[g]||0;if(n>=q)return;cookingSession.added[g]=n+1;cookingSession.feedback="已放入 "+item.label+" "+(n+1)+" / "+q+" 個。";return render(); }
    if (action === "cooking-distractor") { if(cookingSession)cookingSession.feedback="糖果和玩具是 WANT 想要，不是這份食譜的 NEED 必需食材；把金幣留給食材吧。";return render(); }
    if (action === "begin-cooking") { if(!cookingSession||cookingSession.phase!=="prep")return;const r=K.RECIPES[cookingSession.recipeId],ready=Object.entries(r.inputs).every(([g,q])=>(saved.kingdom.inventory[g]||0)>=q);if(!ready){cookingSession.feedback="食材還沒備齊，請依清單到市場採購或農田收成。";return render();}cookingSession.phase="cook";cookingSession.added={};cookingSession.step=-1;cookingSession.feedback="備料完成，照食譜逐項放入食材。";return render(); }
    if (action === "begin-cooking-steps") { if(!cookingSession||cookingSession.phase!=="cook"||cookingSession.step>=0)return;const r=K.RECIPES[cookingSession.recipeId],ready=Object.entries(r.inputs).every(([g,q])=>(cookingSession.added?.[g]||0)===q);if(!ready)return showToast("請先放入清單中的食材。","info");cookingSession.step=0;cookingSession.stirs=0;cookingSession.feedback="食材準備完成，開始料理！";return render(); }
    if (action === "cooking-step") { if(!cookingSession||cookingSession.phase!=="cook"||cookingSession.step<0)return;const step=Number(button.dataset.step);if(step!==cookingSession.step){cookingSession.feedback="依序完成目前亮起來的料理動作。";return render();}if(step===1&&(cookingSession.stirs||0)<2){cookingSession.stirs=(cookingSession.stirs||0)+1;cookingSession.feedback="火候剛好！再翻炒一次。";playSound("click");return render();}cookingSession.step++;playSound("correct");if(cookingSession.step<3){cookingSession.feedback=["食材洗淨切好了！現在看準火候翻炒。","香味出來了！最後把料理裝盤。","料理完成，看看標價是否符合成本。"][step];return render();}const recipeId=cookingSession.recipeId,result=K.cook(saved,recipeId,{purchaseMissing:false});if(!result.ok){cookingSession.phase="prep";cookingSession.step=0;cookingSession.feedback=result.reason;return render();}cookingSession=null;cookingNotice=result.recipe.label+"完成並放上展示架！食材成本 "+result.ingredientCost+" 元。開門後可以逐位為客人調整售價。";persist();playSound("level");showToast(cookingNotice,"success");return render(); }    if (action === "cancel-cooking") { cookingSession=null;return render(); }
    if (action === "sell-jewelry") { const result=K.tradeInvestmentItem(saved,`jewel-${id}`,"sell");if(!result.ok)return showToast(result.reason,"warn");persist();playSound("coin");showToast(`今日行情出售${result.label}，收入 ${result.total} 元，損益 ${result.profit>=0?"+":""}${result.profit} 元。`,"success");return render(); }
    if (action === "start-job") { const stationTab=id==="recycle"?"work-recycle":id==="courier"?"work-courier":"";if(!stationTab||kingdomTab!==stationTab||!K.JOBS[id])return showToast("請到這份工作專屬的地點再開始。","info");if(jobSession)return showToast("先完成或離開目前進行中的工作。","warn");if(saved.kingdom.jobClaims[`${K.dayKey()}:${id}`])return showToast("今天已完成這份工作，明天再來吧！","warn");jobSession=id==="recycle"?{id,step:0,phase:"collect",feedback:"尋找散落垃圾，回收站分類完成後領取報酬。",collected:{},sorted:{}}:{id,step:0,phase:"deliver",feedback:"從工作站紅色寄貨箱取貨，再送到指定收件地點。",selected:null,delivered:{}};kingdomTab="jobs";lastJobHintText="";if(id==="courier")pendingWorldNavigation="courier-workstation";return setScreen("world"); }
    if (action === "cancel-job") { jobSession=null;window.MoneyQuestThreeWorld?.setJobActivity(null);return render(); }
    if (action === "return-world-job") return setScreen("world");
    if (action === "recycle-item") { if(jobSession?.id!=="recycle")return;jobSession.selected=id;jobSession.feedback=`已拿起${K.RECYCLABLES.find(item=>item.id===id)?.name||"回收物"}，請放進合適的分類區。`;return render(); }
    if (action === "recycle-bin") { if(jobSession?.id!=="recycle")return;const itemId=jobSession.selected;if(!itemId)return showToast("先點選一件回收物，或直接拖曳到分類區。","info");return sortRecycleItem(itemId,id); }
    if (action === "delivery-item") { if(jobSession?.id!=="courier")return;jobSession.selected=id;jobSession.feedback=`已拿起${DELIVERY_ROUTES[Number(id)]?.package||"包裹"}，請送到正確地點。`;return render(); }
    if (action === "delivery-stop") { if(jobSession?.id!=="courier")return;const packageIndex=Number(jobSession.selected),destinationIndex=Number(id);if(!Number.isInteger(packageIndex)||!DELIVERY_ROUTES[packageIndex])return showToast("先拿起一件包裹。","info");if(packageIndex!==destinationIndex){jobSession.feedback=`這不是${DELIVERY_ROUTES[packageIndex].package}的收件地點，請再找找看。`;playSound("wrong");return render();}jobSession.delivered||={};jobSession.delivered[packageIndex]=true;jobSession.selected="";jobSession.feedback=`✅ ${DELIVERY_ROUTES[packageIndex].package}送到${DELIVERY_ROUTES[destinationIndex].destination}了！`;playSound("correct");if(Object.keys(jobSession.delivered).length===DELIVERY_ROUTES.length)return completeJobChallenge();return render(); }
    if (action === "deposit" || action === "withdraw") { const amount=action==="deposit"?app.querySelector("#saving-amount")?.value:10; const result=action==="deposit"?K.deposit(saved,amount):K.withdraw(saved,amount); if(!result.ok)return showToast(result.reason,"warn"); persist(); playSound("coin"); if(result.goalReached)showToast("🎉 存錢目標達成！小怪獸為你開心變色慶祝！","success"); return render(); }
    if (action === "trade") { const result=K.trade(saved,id,1,button.dataset.side); if(!result.ok)return showToast(result.reason,"warn"); persist(); playSound(button.dataset.side==="sell"?"coin":"click"); showToast(button.dataset.side==="buy"?`買入完成：花費 ${result.total} 枚。每天價格都可能不同。`:`賣出收入 ${result.total} 枚，估算利潤 ${result.profit} 枚（扣除成本）。`,"success"); return render(); }
    if (action === "investment-trade") { const result=K.tradeInvestmentItem(saved,id,button.dataset.side);if(!result.ok)return showToast(result.reason,"warn");persist();playSound(button.dataset.side==="sell"?"coin":"click");showToast(button.dataset.side==="buy"?`買入${result.label}，花費 ${result.total} 枚。`:`依今日行情售出${result.label}，收入 ${result.total} 枚，估算損益 ${result.profit>=0?"+":""}${result.profit} 枚。`,"success");return render(); }
    if (action === "cook") { const result=K.cook(saved,id); if(!result.ok)return showToast(result.reason,"warn"); persist(); playSound("correct"); showToast(`完成${result.recipe.label}！本次採購成本 ${result.cost} 枚；出售可得 ${result.recipe.sale} 枚。`,"success"); return render(); }
    if (action === "sell-meal") { const result=K.tradeInvestmentItem(saved,id,"sell"); if(!result.ok)return showToast(result.reason,"warn"); persist(); playSound("coin"); showToast(`料理依今日行情出售，收入 ${result.total} 元，估算損益 ${result.profit>=0?"+":""}${result.profit} 元。`,"success"); return render(); }
    if (action === "start-business") return startBusinessDay();
    if (action === "business-offer") return offerBusinessOrder();
    if (action === "finish-business") { const result=K.finishShopDay(saved,businessSession);if(!result.ok)return showToast(result.reason,"warn");businessResult=result;persist();playSound(result.profit>=0?"level":"wrong");return setScreen("business-result"); }
    if (action === "cancel-business") { businessSession=null;businessResult=null;kingdomTab="cooking";return setScreen("kingdom"); }
    if (action === "buy-outfit") { const result=K.buyOutfit(saved,id); if(!result.ok)return showToast(result.reason,"warn"); persist(); playSound("correct"); showToast(`買下${result.item.label}並穿戴完成！${result.item.kind==="need"?"這是實用的 NEED。":"這是裝飾性的 WANT。"}`,"success"); return render(); }
    if (action === "equip") { if(!K.equip(saved,id))return showToast("這件服飾尚未擁有。","warn"); persist(); playSound("click"); return render(); }
    if (action === "town-build") {
      const result = window.MoneyQuestTown.build(saved,id);
      if (!result.ok) return showToast(result.reason,"warn");
      if (saved.quests.townBuild?.status === "active") { saved.quests.townBuild.status = "complete"; saved.quests.townBuild.rewardClaimed = true; }
      persist(); playSound("level");
      showToast(`${result.name}建造完成！獲得 15 EXP。`,"success");
      return render();
    }
    if (action === "buy-material") { const result=window.MoneyQuestTown.buyMaterial(saved,id);if(!result.ok)return showToast(result.reason,"warn");persist();playSound("coin");showToast(`買入建材 ${result.count} 個，花費 ${result.total} 枚。`,"success");return render(); }
    if (action === "place-object") { const type=app.querySelector("#place-type")?.value,x=app.querySelector("#place-x")?.value,z=app.querySelector("#place-z")?.value,result=window.MoneyQuestTown.placeObject(saved,type,x,z);if(!result.ok)return showToast(result.reason,"warn");persist();playSound("level");showToast(`${result.item.label}已放在建造區 X ${result.x}、Z ${result.z}。`,"success");return render(); }
    if (action === "salvage-object") { const result=window.MoneyQuestTown.salvageObject(saved,button.dataset.index);if(!result.ok)return showToast(result.reason,"warn");persist();playSound("coin");showToast(`拆解${result.item.label}並回收建材。`,"success");return render(); }
    if (action === "buy-room-decor") { const result=window.MoneyQuestTown.buyRoomDecor(saved,id);if(!result.ok)return showToast(result.reason,"warn");persist();playSound("correct");showToast(`買下${result.item.label}，已放進房間。`,"success");return render(); }
    if (action === "leave-room") return setScreen("world");
    if (action === "claim-rent") { const result=K.claimRent(saved); if(!result.ok)return showToast(result.reason,"warn"); persist(); playSound("coin"); showToast(`商店租金入帳 ${result.amount} 枚！資產正在為小鎮帶來收入。`,"success"); return render(); }
    if (action === "buy-house-part") { const result=window.MoneyQuestTown.buyHousePart(saved,id); if(!result.ok)return showToast(result.reason,"warn"); persist(); playSound("coin"); showToast(`買好${result.part.name}，花費 ${result.part.cost} 枚。${result.complete?"組件齊全，可以建造房子了！":"再規劃其他組件。"}`,"success"); return render(); }
    if (action === "minigames") return setScreen("mini-hub");
    if (action === "start-minigame") return startMiniGame(id);
    if (action === "mini-move") return handleMiniMove(Number(button.dataset.dx),Number(button.dataset.dy));
    if (action === "mini-puzzle-submit") {
      const answer=app.querySelector("#puzzle-answer")?.value ?? "";
      if(answer==="")return showToast("先輸入找零金額再開寶箱。","warn");
      const result=window.MoneyQuestMinigames.answerPuzzle(miniSession,answer);
      miniSession.feedback=result.correct?"✅ 正確！50 − 18 = 32 元，寶箱打開了。":"💡 再想想：50 元付 18 元，找回 32 元。";
      return updateMiniAfterAction(result);
    }
    if (action === "use-clue") {
      if(saved.inventory.clues<1)return showToast("背包裡沒有線索了。","warn");
      saved.inventory.clues--;miniSession.feedback="提示：先算 50 − 10 = 40，再從 40 減去 8。";S.saveProfile(saved);return render();
    }
    if (action === "mini-select-item") { miniSession.selectedItem=id;miniSession.feedback=`已選擇${window.MoneyQuestMinigames.priceItems.find(item=>item.id===id)?.name}，再選價格。`;return render(); }
    if (action === "mini-price") {
      if(!miniSession.selectedItem)return showToast("先點選或拖曳一項商品，再配對價格牌。","warn");
      return matchMiniPrice(miniSession.selectedItem,Number(button.dataset.price));
    }
    if (action === "mini-budget-submit") {
      const result=window.MoneyQuestMinigames.submitBudget(miniSession);
      if(!result.ok)return showToast(result.reason,"warn");
      miniSession.feedback=`分配完成：${result.correct} 項規劃合理。先顧生活需要、限制娛樂支出，並保留儲蓄。`;
      return updateMiniAfterAction(result);
    }
    if (action === "mini-deal-answer") return updateMiniAfterAction(window.MoneyQuestMinigames.answerDeal(miniSession,button.dataset.choice));
    if (action === "enter-shop") return startShopRun();
    if (action === "shop-step-prev") { shopStep=Math.max(1,shopStep-1);saveRunDrafts();return render(); }
    if (action === "shop-step-next") {
      if(shopStep===1&&!cartCount())return showToast("先選一樣商品，再繼續喔！","warn");
      if(shopStep===2&&!shopRun.budgetChoice)return showToast("先選出預算答案，再繼續喔！","warn");
      shopStep=Math.min(3,shopStep+1);saveRunDrafts();return render();
    }
    if (action === "toggle-coupon") { shopRun.useCoupon=!shopRun.useCoupon;shopRun.budgetChoice="";saveRunDrafts();return render(); }
    if (action === "forest-step-prev") { forestStep=1;saveRunDrafts();return render(); }
    if (action === "forest-step-next") { if(forestRun.spend+forestRun.save+forestRun.invest!==C.forestBudget)return showToast("先把 500 元全部安排好，再繼續喔！","warn");forestStep=2;saveRunDrafts();return render(); }
    if (action === "enter-forest") {
      if (!saved.keys.shop) return showToast("先通過智慧購物村取得 KEY 1。", "warn");
      return startForestRun();
    }
    if (action === "open-chest") {
      if (!(saved.keys.shop && saved.keys.forest)) return showToast("收集兩把 KEY 才能開寶箱喔！", "warn");
      return setScreen("castle");
    }
    if (action === "show-summary") { if(!saved.exploration.castleSolved)return showToast("先完成城堡挑戰再看成果喔。","warn");return setScreen("summary"); }
    if (action === "restore-heart") { const result=Story.restoreHeart(saved);if(!result.ok)return showToast(result.reason,"warn");persist();playSound("chest");return setScreen("heart"); }
    if (action === "castle-answer") {
      const result=window.MoneyQuestMeta.answerCastle(saved,button.dataset.value);
      if(!result.ok){showToast(result.reason,"warn");playSound("wrong");return;}
      if(result.solved){visitArea("castle");persist();playSound("chest");return render();}
      persist();playSound("correct");showToast(result.reason,"success");return render();
    }
    if (action === "plus-item" || action === "minus-item") {
      const item = C.shopItems.find((entry) => entry.id === id);
      if (!item) return;
      const current = shopRun.cart[id] || 0;
      if (action === "plus-item") {
        if (shopTotal() + item.price > C.shopBudget) {
          window.MoneyQuestNPCs.recordBudgetAttempt(saved);
          S.saveProfile(saved);
          return showToast("預算不夠囉！試著先計算總額，或移除一樣想要的商品。", "warn");
        }
        shopRun.cart[id] = current + 1;
      } else if (current <= 1) delete shopRun.cart[id];
      else shopRun.cart[id] = current - 1;
      shopRun.budgetChoice="";
      saveRunDrafts();
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
      return;
    }
    if (action === "clear-cart") {
      shopRun.cart = {};
      shopRun.budgetChoice = "";
      saveRunDrafts();
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
      return;
    }
    if (action === "submit-shop") { const before = saved.keys.shop; submitShop(); if (shopRun.result) { playSound(shopRun.result.score >= 70 ? (before ? "level" : "key") : "wrong"); } return; }
    if (action === "retry-shop") { shopRun=blankShopRun();shopStep=1;saveRunDrafts();return setScreen("shop"); }
    if (action === "allocation-plus" || action === "allocation-minus") {
      const delta = action === "allocation-plus" ? 25 : -25;
      const total = forestRun.spend + forestRun.save + forestRun.invest;
      if (delta > 0 && total + delta > C.forestBudget) return showToast("500 元已經分完囉！", "warn");
      forestRun[id] = Math.max(0, Math.min(C.forestBudget, forestRun[id] + delta));
      saveRunDrafts();
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
      return;
    }
    if (action === "submit-forest") { const before = saved.keys.forest; submitForest(); if (forestRun.result) playSound(forestRun.result.score >= 70 ? (before ? "level" : "key") : "wrong"); return; }
    if (action === "retry-forest") { forestRun=blankForestRun();forestStep=1;saveRunDrafts();return setScreen("forest"); }
    if (action === "mini-hub") return setScreen("mini-hub");
    if (action === "replay") return replay();
    if (action === "reset") return replay();
  });

  document.addEventListener("keydown", (event) => {
    if(screen==="world"&&event.key.toLowerCase()==="m"&&!event.ctrlKey&&!event.metaKey){const open=!app.querySelector(".world-frame")?.classList.contains("map-open");if(open){closeNpcDialog();const eventDialog=app.querySelector("#event-dialog");if(eventDialog)eventDialog.hidden=true;window.MoneyQuestThreeWorld?.setMapZoom(0);}setMapOpen(open);event.preventDefault();return;}
    if (event.key !== "Escape") return;
    if (app.querySelector(".world-frame.map-open")) { setMapOpen(false); return; }
    const dialog = app.querySelector("#npc-dialog");
    if (dialog && !dialog.hidden) closeNpcDialog();
    const eventDialog = app.querySelector("#event-dialog");
    if (eventDialog && !eventDialog.hidden) eventDialog.hidden = true;
  });

  document.addEventListener("dragstart",(event)=>{
    const item=event.target.closest("[data-drag-item]");
    if(item&&miniSession?.id==="price-match")event.dataTransfer?.setData("text/plain",item.dataset.dragItem);
    if(item&&jobSession?.id==="recycle")event.dataTransfer?.setData("text/plain",item.dataset.dragItem);
  });
  document.addEventListener("dragover",(event)=>{if(event.target.closest(".price-bin,.recycle-bin"))event.preventDefault();});
  document.addEventListener("drop",(event)=>{
    const recycleBin=event.target.closest(".recycle-bin");if(recycleBin&&jobSession?.id==="recycle"){event.preventDefault();const itemId=event.dataTransfer?.getData("text/plain");if(itemId)sortRecycleItem(itemId,recycleBin.dataset.id);return;}
    const bin=event.target.closest(".price-bin");if(!bin||miniSession?.id!=="price-match")return;
    event.preventDefault();const itemId=event.dataTransfer?.getData("text/plain");if(itemId)matchMiniPrice(itemId,Number(bin.dataset.price));
  });
  document.addEventListener("keydown",(event)=>{
    if(screen!=="mini-game"||miniSession?.id!=="coin-rush")return;
    if(event.target&&["INPUT","TEXTAREA"].includes(event.target.tagName))return;
    const key=event.key.toLowerCase();
    const directions={arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1],arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0]};
    if(directions[key]){event.preventDefault();handleMiniMove(...directions[key]);}
  });

  render();
})();
