/* Shared kingdom economy: all rewards and purchases use the main profile wallet. */
(function () {
  "use strict";
  const JOBS = {
    recycle: { label: "環保小尖兵", reward: 24, produce: 0, lesson: "分類回收能讓資源再次被使用。" },
    courier: { label: "村莊快遞員", reward: 30, produce: 0, lesson: "完成委託才能領到報酬，時間和努力都有價值。" }
  };
  const GOODS = {
    carrot: { label: "紅蘿蔔", base: 8, icon: "🥕" },
    berry: { label: "森林莓果", base: 12, icon: "🫐" },
    grain: { label: "小麥", base: 10, icon: "🌾" }
  };
  const CROPS = {
    carrot: { label: "胡蘿蔔", icon: "🥕", seedCost: 5, growMs: 30000, yield: 2 },
    berry: { label: "莓果", icon: "🫐", seedCost: 8, growMs: 45000, yield: 2 },
    grain: { label: "小麥", icon: "🌾", seedCost: 6, growMs: 38000, yield: 3 }
  };
  const RECIPES = { soup: { label: "蔬菜湯", inputs: { carrot: 2 }, output: "meal", sale: 26, lesson: "料理售價要高於食材成本，才有毛利。" }, tart: { label: "莓果塔", inputs: { berry: 2, grain: 1 }, output: "meal", sale: 42, lesson: "加工能增加價值，但仍要先計算成本。" } };
  const GEMSTONES = {
    amethyst: { label:"紫水晶", icon:"💜", value:18 },
    sapphire: { label:"藍寶石", icon:"💙", value:22 },
    emerald: { label:"綠寶石", icon:"💚", value:24 }
  };
  const JEWELRY_DESIGNS = {
    ring: { label:"小小戒指", icon:"💍", settingCost:12, baseSale:34 },
    pendant: { label:"項鍊墜飾", icon:"📿", settingCost:18, baseSale:48 },
    bracelet: { label:"寶石手鍊", icon:"✨", settingCost:24, baseSale:62 }
  };
  const RECYCLABLES = [
    { id:"peel", name:"香蕉皮", icon:"🍌", bin:"compost", material:1 },
    { id:"box", name:"乾淨紙箱", icon:"📦", bin:"paper", material:2 },
    { id:"bottle", name:"寶特瓶", icon:"🧴", bin:"plastic", material:2 },
    { id:"can", name:"鋁罐", icon:"🥫", bin:"metal", material:2 },
    { id:"battery", name:"舊電池", icon:"🔋", bin:"special", material:3 }
  ];
  const RECYCLE_BINS = [
    {id:"compost",name:"廚餘堆肥",icon:"🌱"},{id:"paper",name:"紙類回收",icon:"📄"},
    {id:"plastic",name:"塑膠回收",icon:"♻️"},{id:"metal",name:"金屬回收",icon:"🪙"},
    {id:"special",name:"電池專區",icon:"⚠️"}
  ];
  const SHOP_ORDERS = [
    {customer:"小兔米米",icon:"🐰",recipe:"soup",maxPrice:30},
    {customer:"熊熊阿力",icon:"🐻",recipe:"tart",maxPrice:55},
    {customer:"狐狸樂樂",icon:"🦊",recipe:"soup",maxPrice:38},
    {customer:"松鼠朵朵",icon:"🐿️",recipe:"tart",maxPrice:48},
    {customer:"小鹿波波",icon:"🦌",recipe:"soup",maxPrice:33}
  ];
  const OUTFITS = [
    { id: "cap", slot: "hat", label: "探險帽", icon: "🧢", cost: 35, kind: "want" },
    { id: "scarf", slot: "top", label: "彩虹圍巾", icon: "🧣", cost: 45, kind: "want" },
    { id: "leaf-pack", slot: "bag", label: "葉子背包", icon: "🎒", cost: 60, kind: "want" },
    { id: "gold-pack", slot: "bag", label: "財富守護者金背包", icon: "🎒✨", cost: 0, kind: "reward" },
    { id: "raincoat", slot: "top", label: "雨天外套", icon: "🧥", cost: 50, kind: "need" }
  ];
  const dayKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  function ensure(state) {
    state.kingdom ||= {};
    const k = state.kingdom;
    k.inventory ||= { carrot: 0, berry: 0, grain: 0, meal: 0, soup: 0, tart: 0 };
    for (const item of ["carrot", "berry", "grain", "meal", "soup", "tart"]) k.inventory[item] = Math.max(0, Math.floor(Number(k.inventory[item]) || 0));
    k.inventoryCost ||= {};
    for (const item of ["carrot", "berry", "grain", "soup", "tart"]) k.inventoryCost[item] = Math.max(0, Math.floor(Number(k.inventoryCost[item]) || 0));
    k.jobClaims ||= {};
    k.gardenPlots = Array.isArray(k.gardenPlots) ? k.gardenPlots.slice(0, 3).map(plot => plot && CROPS[plot.cropId] ? { cropId: plot.cropId, plantedAt: Math.max(0, Number(plot.plantedAt) || 0), readyAt: Math.max(0, Number(plot.readyAt) || 0), watered: plot.watered === true } : null) : [null, null, null];
    while (k.gardenPlots.length < 3) k.gardenPlots.push(null);
    k.materials ||= { wood: 0, stone: 0 };
    for (const id of ["wood", "stone"]) k.materials[id] = Math.max(0, Math.min(999, Math.floor(Number(k.materials[id]) || 0)));
    k.placedObjects = Array.isArray(k.placedObjects) ? k.placedObjects.slice(-24).filter(item => item && ["wood-block", "stone-block", "lantern", "planter"].includes(item.type) && Number.isInteger(item.x) && Number.isInteger(item.z) && item.x >= 16 && item.x <= 30 && item.z >= 11 && item.z <= 25) : [];
    k.roomDecor = Array.isArray(k.roomDecor) ? [...new Set(k.roomDecor.filter(id => ["bed", "lamp", "rug", "plant"].includes(id)))].slice(0, 4) : [];
    k.ownedOutfits ||= [];
    k.equipped ||= { hat: "", top: "", bag: "" };
    k.completedTasks ||= [];
    k.unlockedRegions ||= ["village", "farm"];
    k.marketDay ||= "";
    k.marketPrices ||= {};
    k.lastMood ||= "happy";
    k.character ||= { name: "小金", color: "#f4bd45" };
    k.savings = Math.max(0, Math.floor(Number(k.savings) || 0));
    k.savingsGoal = Math.max(50, Math.floor(Number(k.savingsGoal) || 100));
    k.business ||= { lastBusinessDay:"", bestProfit:0, daysOperated:0, ordersServed:0, totalProfit:0 };
    k.gemstones ||= { amethyst:0, sapphire:0, emerald:0 };
    k.gemstoneCost ||= { amethyst:0, sapphire:0, emerald:0 };
    for(const id of Object.keys(GEMSTONES))k.gemstones[id]=Math.max(0,Math.min(99,Math.floor(Number(k.gemstones[id])||0)));
    for(const id of Object.keys(GEMSTONES))k.gemstoneCost[id]=Math.max(0,Math.min(999999,Math.floor(Number(k.gemstoneCost[id])||0)));
    k.jewelry=Array.isArray(k.jewelry)?k.jewelry.filter(item=>item&&JEWELRY_DESIGNS[item.designId]&&GEMSTONES[item.gemId]).slice(-30):[];
    return k;
  }
  function marketPricesFor(date) {
    const today=dayKey(date);let seed=Number(today.replaceAll("-",""))||1;const prices={};
    for(const[id,good]of Object.entries(GOODS)){seed=(seed*48271)%2147483647;prices[id]=Math.max(3,Math.round(good.base*(.75+(seed%51)/100)));}
    return prices;
  }
  function rollMarket(state, date = new Date()) {
    const k = ensure(state), today = dayKey(date);
    if (k.marketDay !== today) {
      k.marketPrices = marketPricesFor(date);
      k.marketDay = today;
    }
    return k.marketPrices;
  }
  function doJob(state, id, date = new Date()) {
    const k = ensure(state), job = JOBS[id], today = dayKey(date);
    if (!job) return { ok: false, reason: "找不到這份工作。" };
    if (k.jobClaims[`${today}:${id}`]) return { ok: false, reason: "今天已完成這份工作，明天再來吧！" };
    k.jobClaims[`${today}:${id}`] = true;
    k.completedTasks.push(`${today}:${id}`);
    state.profile.coins += job.reward;
    state.profile.xp += 10;
    state.profile.level = Math.floor(state.profile.xp / 100) + 1;
    if (job.produce) k.inventory.carrot += job.produce;
    if (id === "recycle") { k.materials.wood = Math.min(999, k.materials.wood + 1); k.materials.stone = Math.min(999, k.materials.stone + 1); }
    k.lastMood = "happy";
    return { ok: true, reward: job.reward, produce: job.produce, materials: id === "recycle" ? { wood: 1, stone: 1 } : null, lesson: job.lesson };
  }
  function claimRent(state, date = new Date()) {
    const k = ensure(state), today = dayKey(date), shopLevel = Number(state.buildings?.shop?.level || 0);
    if (!shopLevel) return { ok: false, reason: "先建好小鎮商店，才能開始收租。" };
    if (k.lastRentDate === today) return { ok: false, reason: "今天已收過租金，明天再來查看。" };
    const amount = shopLevel * 8;
    k.lastRentDate = today; k.rentEarned = (k.rentEarned || 0) + amount;
    state.profile.coins += amount; k.lastMood = "excited";
    return { ok: true, amount, shopLevel };
  }
  function deposit(state, amount) {
    const n = Math.floor(Number(amount));
    if (!Number.isFinite(n) || n <= 0) return { ok: false, reason: "請輸入正確的存款金額。" };
    if (n > state.profile.coins) return { ok: false, reason: "金幣不足，不能存入超過手上的金額。" };
    const k = ensure(state); state.profile.coins -= n; k.savings += n; k.lastMood = "calm";
    return { ok: true, amount: n, goalReached: k.savings >= k.savingsGoal };
  }
  function withdraw(state, amount) {
    const n = Math.floor(Number(amount)), k = ensure(state);
    if (!Number.isFinite(n) || n <= 0 || n > k.savings) return { ok: false, reason: "請確認存款金額。" };
    k.savings -= n; state.profile.coins += n; return { ok: true, amount: n };
  }
  function trade(state, id, qty, side, date = new Date()) {
    const k = ensure(state), item = GOODS[id], count = Math.floor(Number(qty)), price = rollMarket(state,date)[id];
    if (!item || !Number.isFinite(count) || count < 1 || count > 20 || !["buy","sell"].includes(side)) return { ok: false, reason: "請確認商品和數量。" };
    if (side === "buy") {
      if (state.profile.coins < price * count) return { ok: false, reason: "金幣不足，先工作賺取金幣吧。" };
      state.profile.coins -= price * count; k.inventory[id] += count; k.inventoryCost[id] += price * count;
    } else {
      if (k.inventory[id] < count) return { ok: false, reason: `背包裡沒有足夠的${item.label}。` };
      const costBasis=Math.min(k.inventoryCost[id],Math.round(k.inventoryCost[id]*count/k.inventory[id]));
      k.inventory[id] -= count; k.inventoryCost[id]-=costBasis; state.profile.coins += price * count;
      return { ok: true, price, total: price * count, side, costBasis, profit: price * count-costBasis };
    }
    return { ok: true, price, total: price * count, side };
  }
  function investmentMarket(state,date=new Date()){
    const k=ensure(state),today=dayKey(date),prices=rollMarket(state,date),previousDate=new Date(date.getFullYear(),date.getMonth(),date.getDate()-1),previousGoods=marketPricesFor(previousDate),price=(id,base,when=date)=>{let seed=Number(dayKey(when).replaceAll("-",""))||1;for(const char of id)seed=(seed*33+char.charCodeAt(0))%2147483647;return Math.max(1,Math.round(base*(.8+(seed%41)/100)));},withTrend=(item,previous)=>({...item,previous,change:item.price-previous,trend:item.price>previous?"up":item.price<previous?"down":"flat"});
    const items=[];
    for(const[id,item]of Object.entries(GOODS))items.push(withTrend({id,kind:"produce",label:item.label,icon:item.icon,base:item.base,price:prices[id],owned:k.inventory[id]||0},previousGoods[id]));
    for(const[id,recipe]of Object.entries(RECIPES)){const current=price(id,recipe.sale),previous=price(id,recipe.sale,previousDate);items.push(withTrend({id,kind:"food",label:recipe.label,icon:id==="soup"?"🍲":"🥧",base:recipe.sale,price:current,owned:k.inventory[id]||0},previous));}
    for(const[id,gem]of Object.entries(GEMSTONES)){const itemId=`gem-${id}`,current=price(itemId,gem.value),previous=price(itemId,gem.value,previousDate);items.push(withTrend({id:itemId,kind:"gem",label:gem.label,icon:gem.icon,base:gem.value,price:current,owned:k.gemstones[id]||0},previous));}
    for(const[designId,design]of Object.entries(JEWELRY_DESIGNS))for(const[gemId,gem]of Object.entries(GEMSTONES)){const id=`stock-${designId}-${gemId}`,base=design.baseSale+gem.value+9,current=price(id,base),previous=price(id,base,previousDate);items.push(withTrend({id,kind:"jewelry-stock",label:`${gem.label}${design.label}`,icon:design.icon,base,price:current,owned:0},previous));}
    for(const item of k.jewelry){const id=`jewel-${item.id}`,base=Number(item.marketBase)||item.salePrice||1,current=price(id,base),previous=price(id,base,previousDate);items.push(withTrend({id,kind:"jewelry",label:`${GEMSTONES[item.gemId]?.label||"寶石"}${JEWELRY_DESIGNS[item.designId]?.label||"首飾"}`,icon:JEWELRY_DESIGNS[item.designId]?.icon||"💎",base,price:current,owned:1},previous));}
    return {day:today,items};
  }
  function tradeInvestmentItem(state,id,side,date=new Date()){
    const k=ensure(state),market=investmentMarket(state,date),item=market.items.find(entry=>entry.id===id);
    if(!item||!["buy","sell"].includes(side))return {ok:false,reason:"找不到這件市場商品。"};
    const price=item.price;
    if(item.kind==="jewelry-stock"&&side==="buy"){
      if(state.profile.coins<price)return {ok:false,reason:"金幣不足，先完成工作或出售物品。"};
      state.profile.coins-=price;const[,designId,gemId]=id.split("-"),design=JEWELRY_DESIGNS[designId],gem=GEMSTONES[gemId];
      const jewelry={id:`j-${Date.now().toString(36)}-${Math.floor(Math.random()*0xFFFFFF).toString(36)}`,gemId,designId,quality:1,salePrice:item.base,marketBase:item.base,settingCost:0,gemCost:0,purchaseCost:price};k.jewelry.push(jewelry);return {ok:true,side,price,total:price,profit:0,label:item.label};
    }
    if(item.kind==="produce"||item.kind==="food"){
      const idInInventory=item.id;
      if(side==="buy"){
        if(state.profile.coins<price)return {ok:false,reason:"金幣不足，先完成工作或出售物品。"};
        state.profile.coins-=price;k.inventory[idInInventory]++;k.inventoryCost[idInInventory]+=price;if(item.kind==="food")k.inventory.meal++;return {ok:true,side,price,total:price,profit:0,label:item.label};
      }
      if(k.inventory[idInInventory]<1)return {ok:false,reason:`背包裡沒有${item.label}可以出售。`};
      const count=k.inventory[idInInventory],costBasis=Math.min(k.inventoryCost[idInInventory],Math.round(k.inventoryCost[idInInventory]/count));k.inventory[idInInventory]--;k.inventoryCost[idInInventory]-=costBasis;if(item.kind==="food")k.inventory.meal=Math.max(0,k.inventory.meal-1);state.profile.coins+=price;return {ok:true,side,price,total:price,profit:price-costBasis,costBasis,label:item.label};
    }
    if(item.kind==="gem"){
      const gemId=item.id.slice(4);
      if(side==="buy"){if(state.profile.coins<price)return {ok:false,reason:"金幣不足，先完成工作或出售物品。"};state.profile.coins-=price;k.gemstones[gemId]++;k.gemstoneCost[gemId]+=price;return {ok:true,side,price,total:price,profit:0,label:item.label};}
      if(k.gemstones[gemId]<1)return {ok:false,reason:`背包裡沒有${item.label}可以出售。`};const costBasis=k.gemstoneCost[gemId]?Math.min(k.gemstoneCost[gemId],Math.round(k.gemstoneCost[gemId]/k.gemstones[gemId])):0;k.gemstones[gemId]--;k.gemstoneCost[gemId]-=costBasis;state.profile.coins+=price;return {ok:true,side,price,total:price,profit:price-costBasis,costBasis,label:item.label};
    }
    if(item.kind==="jewelry"){
      if(side==="buy")return {ok:false,reason:"這件首飾已在你的背包裡。"};const jewelryId=id.slice(6),index=k.jewelry.findIndex(entry=>entry.id===jewelryId);if(index<0)return {ok:false,reason:"這件首飾已不在背包裡。"};const[jewelry]=k.jewelry.splice(index,1);state.profile.coins+=price;const costBasis=Number(jewelry.purchaseCost)||Number(jewelry.gemCost||0)+Number(jewelry.settingCost||0);return {ok:true,side,price,total:price,profit:price-costBasis,costBasis,label:item.label};
    }
    return {ok:false,reason:"這件物品目前無法交易。"};
  }
  function plantCrop(state, plotIndex, cropId, now = Date.now()) {
    const k = ensure(state), index = Math.floor(Number(plotIndex)), crop = CROPS[cropId];
    if (!Number.isInteger(index) || index < 0 || index >= 3 || !crop) return { ok: false, reason: "請選擇一塊田和一種種子。" };
    if (k.gardenPlots[index]) return { ok: false, reason: "這塊田還有作物，先收成或照顧它。" };
    if (state.profile.coins < crop.seedCost) return { ok: false, reason: `種子需要 ${crop.seedCost} 枚金幣，先去工作賺取吧。` };
    state.profile.coins -= crop.seedCost;
    k.gardenPlots[index] = { cropId, plantedAt: Math.floor(now), readyAt: Math.floor(now + crop.growMs), watered: false };
    return { ok: true, crop, cost: crop.seedCost, plotIndex: index };
  }
  function waterCrop(state, plotIndex, now = Date.now()) {
    const k = ensure(state), index = Math.floor(Number(plotIndex)), plot = k.gardenPlots[index];
    if (!plot) return { ok: false, reason: "這塊田還沒有種植作物。" };
    if (plot.watered) return { ok: false, reason: "今天已經澆過水了，讓作物慢慢生長吧。" };
    if (plot.readyAt <= now) return { ok: false, reason: "作物已經成熟，可以直接收成。" };
    const crop = CROPS[plot.cropId];
    plot.readyAt = Math.max(Math.floor(now), plot.readyAt - Math.round(crop.growMs * .3));
    plot.watered = true;
    return { ok: true, crop, readyAt: plot.readyAt };
  }
  function harvestCrop(state, plotIndex, now = Date.now()) {
    const k = ensure(state), index = Math.floor(Number(plotIndex)), plot = k.gardenPlots[index];
    if (!plot) return { ok: false, reason: "這塊田還沒有作物可以收成。" };
    if (plot.readyAt > now) return { ok: false, reason: `作物還需要 ${Math.ceil((plot.readyAt - now) / 1000)} 秒才會成熟。` };
    const crop = CROPS[plot.cropId];
    k.inventory[plot.cropId] += crop.yield;
    k.inventoryCost[plot.cropId] += crop.seedCost;
    k.gardenPlots[index] = null;
    k.lastMood = "excited";
    return { ok: true, crop, quantity: crop.yield, plotIndex: index };
  }
  function cook(state, id, options = {}) {
    const k = ensure(state), recipe = RECIPES[id];
    if (!recipe) return { ok: false, reason: "找不到這道料理。" };
    const prices = rollMarket(state);
    const missingCost = Object.entries(recipe.inputs).reduce((sum,[good,qty])=>sum+Math.max(0,qty-k.inventory[good])*prices[good],0);
    if (options.purchaseMissing === false && missingCost > 0) return { ok:false, reason:"食材不足；先到投資花園購買，或到環保農田收成。" };
    if (state.profile.coins < missingCost) return { ok: false, reason: `食材不足；今天採購還需要 ${missingCost} 枚金幣。` };
    state.profile.coins -= missingCost;
    let ingredientCost=0;
    for (const [good, qty] of Object.entries(recipe.inputs)) { if (k.inventory[good] < qty) { const missing=qty-k.inventory[good];k.inventory[good]+=missing;k.inventoryCost[good]+=missing*prices[good]; }const basis=Math.min(k.inventoryCost[good],Math.round(k.inventoryCost[good]*qty/k.inventory[good]));ingredientCost+=basis;k.inventoryCost[good]-=basis;k.inventory[good]-=qty; }
    k.inventory.meal += 1;
    k.inventory[id] += 1;
    k.inventoryCost[id] += ingredientCost;
    return { ok: true, cost: missingCost, ingredientCost, estimatedProfit: recipe.sale-ingredientCost, recipe };
  }
  function sellMeal(state, id, requestedPrice) {
    const k = ensure(state), recipe = RECIPES[id];
    if (!recipe || k.inventory[id] < 1) return { ok: false, reason: "背包裡沒有這道料理。" };
    if(requestedPrice!==undefined&&(!Number.isFinite(Number(requestedPrice))||Number(requestedPrice)<5||Number(requestedPrice)>100))return {ok:false,reason:"售價請設定在 5 到 100 元之間。"};
    const requested=Number(requestedPrice),price=requestedPrice===undefined?recipe.sale:Math.max(5,Math.min(100,Math.round(requested/5)*5));
    const maxPrice=Math.max(...SHOP_ORDERS.filter(order=>order.recipe===id).map(order=>order.maxPrice));
    if(price>maxPrice)return {ok:true,sold:false,price,maxPrice,reason:`客人覺得 ${price} 元太貴，暫時沒有買。料理還留在架上；可降到 ${maxPrice} 元以下再試。`};
    const costBasis=Math.min(k.inventoryCost[id],Math.round(k.inventoryCost[id]/k.inventory[id]));
    k.inventory[id]--; k.inventoryCost[id]-=costBasis;k.inventory.meal--; state.profile.coins += price; return { ok: true, sold:true, reward: price, costBasis, profit: price-costBasis, price };
  }  function sortRecyclable(itemId, binId) {
    const item=RECYCLABLES.find(entry=>entry.id===itemId);
    return item?{valid:true,correct:item.bin===binId,item,bin:RECYCLE_BINS.find(entry=>entry.id===binId)||null}:{valid:false,correct:false,item:null,bin:null};
  }
  function beginShopDay(state, date = new Date()) {
    const k=ensure(state), day=dayKey(date);
    if(k.business.lastBusinessDay===day)return {ok:false,reason:"今天已經營業過囉！明天再來接待客人。"};
    const prices={...rollMarket(state,date)};
    const offset=Number(day.replaceAll("-",""))%SHOP_ORDERS.length;
    const orders=SHOP_ORDERS.slice(offset).concat(SHOP_ORDERS.slice(0,offset)).map(order=>({...order}));
    return {ok:true,day,orders,index:0,prices,coins:state.profile.coins,inventory:{...k.inventory},inventoryCost:{...k.inventoryCost},grossRevenue:0,ingredientCost:0,cashSpent:0,profit:0,served:0,left:0,completed:false,committed:false,lastResult:null};
  }
  function quoteShopOrder(session, order=session?.orders?.[session?.index]) {
    if(!session||!order)return null;
    const recipe=RECIPES[order.recipe];if(!recipe)return null;
    const preparedCount=session.inventory[order.recipe]||0;
    if(preparedCount>0){
      const totalCost=session.inventoryCost?.[order.recipe]||0;
      const costBasis=Math.min(totalCost,Math.round(totalCost/preparedCount));
      return {ingredientsCost:costBasis,cashCost:0,costBasis,prepared:true,recipe};
    }
    const ingredientsCost=Object.entries(recipe.inputs).reduce((sum,[good,qty])=>sum+qty*(session.prices[good]||0),0);
    const cashCost=Object.entries(recipe.inputs).reduce((sum,[good,qty])=>sum+Math.max(0,qty-(session.inventory[good]||0))*(session.prices[good]||0),0);
    return {ingredientsCost,cashCost,prepared:false,recipe};
  }
  function offerShopPrice(session, value) {
    if(!session||session.completed||session.committed||!session.orders[session.index])return {ok:false,reason:"本次營業已結束。"};
    const rawPrice=Number(value);if(!Number.isFinite(rawPrice))return {ok:false,reason:"請先調整一個有效的售價。"};
    const price=Math.max(5,Math.min(100,Math.round(rawPrice/5)*5));
    const order=session.orders[session.index],quote=quoteShopOrder(session,order);
    if(price>order.maxPrice){session.left++;session.lastResult={status:"left",order,price,reason:`${order.customer}覺得太貴，先去別家看看。沒有花掉食材。`};session.index++;if(session.index>=session.orders.length)session.completed=true;return {ok:true,...session.lastResult,finished:session.completed};}
    if(session.coins<quote.cashCost){session.left++;session.lastResult={status:"no-funds",order,price,reason:`金幣不足，還差 ${quote.cashCost-session.coins} 元補齊食材；客人先離開了。`};session.index++;if(session.index>=session.orders.length)session.completed=true;return {ok:true,...session.lastResult,finished:session.completed};}
    session.coins-=quote.cashCost;session.cashSpent+=quote.cashCost;
    if(quote.prepared){
      session.inventory[order.recipe]--;
      session.inventory.meal=Math.max(0,(session.inventory.meal||0)-1);
      session.inventoryCost[order.recipe]=Math.max(0,(session.inventoryCost?.[order.recipe]||0)-quote.costBasis);
    }else{
      for(const [good,qty] of Object.entries(quote.recipe.inputs)){const missing=Math.max(0,qty-(session.inventory[good]||0));session.inventory[good]=(session.inventory[good]||0)+missing-qty;}
    }
    session.coins+=price;session.grossRevenue+=price;session.ingredientCost+=quote.ingredientsCost;session.profit+=price-quote.ingredientsCost;session.served++;
    const margin=price-quote.ingredientsCost;
    const reason=margin<0?`${order.customer}買下了！但今天食材估算成本 ${quote.ingredientsCost} 元、售價 ${price} 元，這單虧了 ${Math.abs(margin)} 元。`:
      price<quote.ingredientsCost+5?`${order.customer}很開心地買下了！有賺一點，記得留意食材成本。`:
      price>order.maxPrice-5?`${order.customer}猶豫了一下，還是買下了！這單毛利 ${margin} 元。`:
      `${order.customer}覺得價格合理，順利成交！這單毛利 ${margin} 元。`;
    session.lastResult={status:"sold",order,price,cost:quote.ingredientsCost,cashCost:quote.cashCost,profit:margin,reason};
    session.index++;if(session.index>=session.orders.length)session.completed=true;
    return {ok:true,...session.lastResult,finished:session.completed};
  }
  function finishShopDay(state, session) {
    if(!session?.completed||session.committed)return {ok:false,reason:"先完成所有客人的訂單。"};
    const k=ensure(state);
    if(k.business.lastBusinessDay===session.day)return {ok:false,reason:"今天的營業成果已經結算過。"};
    k.inventory={...session.inventory};k.inventoryCost={...session.inventoryCost};state.profile.coins=session.coins;
    k.business.lastBusinessDay=session.day;k.business.daysOperated++;
    k.business.ordersServed+=session.served;k.business.totalProfit+=session.profit;
    k.business.bestProfit=Math.max(k.business.bestProfit,session.profit);
    state.profile.xp=(state.profile.xp||0)+session.served*3;state.profile.level=Math.floor(state.profile.xp/100)+1;
    session.committed=true;
    return {ok:true,profit:session.profit,revenue:session.grossRevenue,cost:session.ingredientCost,cashSpent:session.cashSpent,served:session.served,left:session.left,coins:state.profile.coins};
  }
  function collectGem(state,gemId){const k=ensure(state),gem=GEMSTONES[gemId];if(!gem)return {ok:false,reason:"找不到這種河岸寶石。"};if(k.gemstones[gemId]>=99)return {ok:false,reason:"背包裡的寶石已經很多了。"};k.gemstones[gemId]++;k.lastMood="excited";return {ok:true,gem,count:k.gemstones[gemId]};}
  function craftJewelry(state,gemId,designId,finishedSteps){
    const k=ensure(state),gem=GEMSTONES[gemId],design=JEWELRY_DESIGNS[designId],steps=Number(finishedSteps);
    if(!gem||!design)return {ok:false,reason:"請選擇寶石和首飾款式。"};
    if(!Number.isInteger(steps)||steps!==4)return {ok:false,reason:"請依序完成洗淨、切磨、拋光和鑲嵌。"};
    if(k.gemstones[gemId]<1)return {ok:false,reason:"這顆寶石已用完，先去河岸收集一顆吧。"};
    if(state.profile.coins<design.settingCost)return {ok:false,reason:`鑲座材料需要 ${design.settingCost} 枚金幣。`};
    const gemCost=k.gemstones[gemId]&&k.gemstoneCost[gemId]?Math.min(k.gemstoneCost[gemId],Math.round(k.gemstoneCost[gemId]/k.gemstones[gemId])):0;k.gemstones[gemId]--;k.gemstoneCost[gemId]-=gemCost;state.profile.coins-=design.settingCost;
    const item={id:`j-${Date.now().toString(36)}-${k.jewelry.length.toString(36)}`,gemId,designId,quality:3,salePrice:design.baseSale+gem.value+9,marketBase:design.baseSale+gem.value+9,gemCost,settingCost:design.settingCost};
    k.jewelry.push(item);k.lastMood="excited";return {ok:true,item,gem,design,profitIfSold:item.salePrice-design.settingCost};
  }
  function sellJewelry(state,itemId){const k=ensure(state),index=k.jewelry.findIndex(item=>item.id===itemId);if(index<0)return {ok:false,reason:"背包裡找不到這件首飾。"};const [item]=k.jewelry.splice(index,1);state.profile.coins+=item.salePrice;k.lastMood="happy";return {ok:true,item,revenue:item.salePrice,profit:item.salePrice-item.settingCost};}
  function buyOutfit(state, id) {
    const k = ensure(state), item = OUTFITS.find(x=>x.id===id);
    if (!item) return { ok: false, reason: "找不到這件服飾。" };
    if (k.ownedOutfits.includes(id)) return { ok: false, reason: "這件服飾已經買過了。" };
    if (state.profile.coins < item.cost) return { ok: false, reason: "金幣不足，先存錢或完成工作。" };
    state.profile.coins -= item.cost; k.ownedOutfits.push(id); k.equipped[item.slot] = id; return { ok: true, item };
  }
  function equip(state, id) {
    const k = ensure(state), item = OUTFITS.find(x=>x.id===id);
    if (!item || !k.ownedOutfits.includes(id)) return false;
    k.equipped[item.slot] = id; return true;
  }
  function unlockRegion(state, id) {
    const k = ensure(state), rules = { bank: state.keys.shop, forest: state.keys.shop, castle: state.keys.shop && state.keys.forest };
    if (!(id in rules) || !rules[id]) return false;
    if (!k.unlockedRegions.includes(id)) k.unlockedRegions.push(id);
    return true;
  }
  window.MoneyQuestKingdom = { JOBS, GOODS, CROPS, RECIPES, GEMSTONES, JEWELRY_DESIGNS, OUTFITS, RECYCLABLES, RECYCLE_BINS, ensure, dayKey, rollMarket, investmentMarket, tradeInvestmentItem, doJob, claimRent, deposit, withdraw, trade, plantCrop, waterCrop, harvestCrop, cook, sellMeal, sortRecyclable, beginShopDay, quoteShopOrder, offerShopPrice, finishShopDay, collectGem, craftJewelry, sellJewelry, buyOutfit, equip, unlockRegion };
})();
