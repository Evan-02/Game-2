/* Persistent town construction and upgrade rules. */
(function () {
  "use strict";
  const CATALOG = [
    { id: "house", name: "小房子", icon: "🏠", cost: 100, description: "解鎖住宅與建設小鎮。", requires: [], maxLevel: 3 },
    { id: "shop", name: "小鎮商店", icon: "🏪", cost: 150, description: "開啟價格配對挑戰。", requires: ["house"], maxLevel: 3 },
    { id: "bank", name: "小鎮銀行", icon: "🏦", cost: 200, description: "開啟儲蓄和預算分配挑戰。", requires: ["house"], maxLevel: 3 },
    { id: "park", name: "綠意公園", icon: "🌳", cost: 100, description: "提升小鎮繁榮度並增加探索獎勵。", requires: ["house"], maxLevel: 2 },
    { id: "vault", name: "神秘金庫", icon: "🏛️", cost: 300, description: "解鎖建設區的寶箱謎題。", requires: ["shop", "bank"], maxLevel: 2 }
  ];
  const HOUSE_PARTS = [{ id: "foundation", name: "穩固地基", cost: 35, icon: "🧱" }, { id: "walls", name: "房屋牆面", cost: 40, icon: "🧱" }, { id: "roof", name: "遮雨屋頂", cost: 25, icon: "🏠" }];
  const definition = (id) => CATALOG.find((building) => building.id === id);
  function level(state, id) { return Number(state.buildings?.[id]?.level || 0); }
  function quote(state, id) {
    const item = definition(id);
    if (!item) return { valid: false, locked: true, reason: "找不到這項建築。" };
    const current = level(state,id);
    const missing = item.requires.filter((required) => level(state,required) < 1);
    if (current >= item.maxLevel) return { valid: false, locked: false, maxed: true, level: current, reason: "已達最高等級。" };
    if (missing.length) return { valid: false, locked: true, level: current, missing, reason: `先建造${missing.map((key) => definition(key).name).join("和")}。` };
    const cost = current === 0 ? item.cost : Math.round(item.cost * (1 + current * .6));
    return { valid: true, locked: false, level: current, nextLevel: current + 1, cost, action: current ? "upgrade" : "build" };
  }
  function build(state, id) {
    const price = quote(state,id);
    if (!price.valid) return { ok: false, reason: price.reason || "目前無法建造。", quote: price };
    if (id === "house" && price.action === "build" && state.kingdom && (state.kingdom.houseParts || []).length < HOUSE_PARTS.length) return { ok: false, reason: "先購買地基、牆面和屋頂三種組件，再建造小屋。", quote: price };
    const partsCredit = id === "house" && price.action === "build" ? Math.min(price.cost, Number(state.kingdom?.housePartsPaid) || 0) : 0;
    const due = price.cost - partsCredit;
    if ((state.profile?.coins || 0) < due) return { ok: false, reason: `還差 ${due - (state.profile?.coins || 0)} 枚金幣。`, quote: price };
    state.profile.coins -= due;
    state.buildings ||= {};
    state.buildings[id] = { level: price.nextLevel, builtAt: Date.now(), upgrades: price.nextLevel - 1 };
    state.profile.xp = (state.profile.xp || 0) + 15;
    state.profile.level = Math.floor(state.profile.xp / 100) + 1;
    if (id === "house") state.exploration.visitedAreas = [...new Set([...(state.exploration.visitedAreas || []), "town"] )];
    if (id === "house" && price.action === "build" && state.kingdom) { state.kingdom.houseParts = []; state.kingdom.housePartsPaid = 0; }
    return { ok: true, id, level: price.nextLevel, cost: due, name: definition(id).name };
  }
  function buyHousePart(state,id) {
    const part=HOUSE_PARTS.find(item=>item.id===id), k=state.kingdom;
    if(!part||!k)return {ok:false,reason:"找不到這項房屋組件。"};
    if(level(state,"house")>0)return {ok:false,reason:"第一棟房子已建成，組件任務完成。"};
    k.houseParts ||= []; if(k.houseParts.includes(id))return {ok:false,reason:"這個組件已經買好了。"};
    if(state.profile.coins<part.cost)return {ok:false,reason:`還差 ${part.cost-state.profile.coins} 枚金幣。`};
    state.profile.coins-=part.cost;k.houseParts.push(id);k.housePartsPaid=(k.housePartsPaid||0)+part.cost;
    return {ok:true,part,complete:k.houseParts.length===HOUSE_PARTS.length};
  }
  const BUILD_TYPES = {
    "wood-block": { label:"木積木", icon:"🪵", cost:{wood:1} },
    "stone-block": { label:"石積木", icon:"🧱", cost:{stone:1} },
    lantern: { label:"路燈", icon:"🏮", cost:{wood:1,stone:1} },
    planter: { label:"花台", icon:"🪴", cost:{wood:1} }
  };
  const ROOM_DECOR = [{id:"bed",label:"小床",icon:"🛏️",cost:18},{id:"lamp",label:"床頭燈",icon:"🪔",cost:12},{id:"rug",label:"彩色地毯",icon:"🟨",cost:10},{id:"plant",label:"窗邊盆栽",icon:"🪴",cost:8}];
  function buyMaterial(state,id,qty=1) {
    const price={wood:6,stone:8}[id],count=Math.max(1,Math.min(10,Math.floor(Number(qty)||1))),k=state.kingdom;
    if(!price||!k)return{ok:false,reason:"找不到這種建材。"};
    const total=price*count;if(state.profile.coins<total)return{ok:false,reason:`還差 ${total-state.profile.coins} 枚金幣。`};
    k.materials||={};k.materials.wood=Number(k.materials.wood)||0;k.materials.stone=Number(k.materials.stone)||0;state.profile.coins-=total;k.materials[id]+=count;return{ok:true,id,count,total};
  }
  function placeObject(state,type,x,z) {
    const item=BUILD_TYPES[type],gx=Math.round(Number(x)),gz=Math.round(Number(z)),k=state.kingdom;
    if(!item||!Number.isFinite(gx)||!Number.isFinite(gz)||gx<16||gx>30||gz<11||gz>25)return{ok:false,reason:"請把積木放在建造區格線內（X 16–30、Z 11–25）。"};
    k.placedObjects||=[];k.materials||={};k.materials.wood=Number(k.materials.wood)||0;k.materials.stone=Number(k.materials.stone)||0;
    if(k.placedObjects.length>=24)return{ok:false,reason:"建造區已放滿 24 格，拆解舊積木可回收材料。"};
    if(k.placedObjects.some(obj=>obj.x===gx&&obj.z===gz))return{ok:false,reason:"這一格已經有物件，請換一個位置。"};
    for(const[id,cost]of Object.entries(item.cost))if(k.materials[id]<cost)return{ok:false,reason:`建造${item.label}需要${id==="wood"?"木材":"石材"} ${cost} 個；可做回收工作或購買建材。`};
    for(const[id,cost]of Object.entries(item.cost))k.materials[id]-=cost;
    k.placedObjects.push({type,x:gx,z:gz});return{ok:true,item,x:gx,z:gz};
  }
  function salvageObject(state,index) {
    const k=state.kingdom,at=Math.floor(Number(index)),object=k?.placedObjects?.[at];if(!object)return{ok:false,reason:"找不到這個建造物件。"};
    const item=BUILD_TYPES[object.type];if(!item)return{ok:false,reason:"這個物件無法回收。"};k.materials||={};k.placedObjects.splice(at,1);for(const[id,cost]of Object.entries(item.cost))k.materials[id]=Math.min(999,(k.materials[id]||0)+cost);return{ok:true,item};
  }
  function buyRoomDecor(state,id) {
    const k=state.kingdom,item=ROOM_DECOR.find(entry=>entry.id===id);if(!item)return{ok:false,reason:"找不到這件房間擺設。"};
    if(!level(state,"house"))return{ok:false,reason:"先完成第一間小屋，才能布置自己的房間。"};
    k.roomDecor||=[];if(k.roomDecor.includes(id))return{ok:false,reason:"已經擁有這件擺設。"};if(state.profile.coins<item.cost)return{ok:false,reason:`還差 ${item.cost-state.profile.coins} 枚金幣。`};
    state.profile.coins-=item.cost;k.roomDecor.push(id);return{ok:true,item};
  }
  function progress(state) {
    const complete = CATALOG.filter((b) => level(state,b.id) > 0).length;
    const upgrades = CATALOG.reduce((sum,b)=>sum+Math.max(0,level(state,b.id)-1),0);
    return { built: complete, total: CATALOG.length, upgrades, percent: Math.round(complete / CATALOG.length * 100) };
  }
  window.MoneyQuestTown = { catalog: CATALOG, houseParts: HOUSE_PARTS, buildTypes:BUILD_TYPES, roomDecor:ROOM_DECOR, level, quote, build, buyHousePart, buyMaterial, placeObject, salvageObject, buyRoomDecor, progress };
})();
