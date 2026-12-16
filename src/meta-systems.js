/* Inventory events, achievement awards, and child-friendly performance ratings. */
(function () {
  "use strict";
  const EVENT_LIST = [
    { id:"red-envelope", icon:"🧧", title:"路邊的紅包", text:"冒險路上發現一個紅包。你可以收下 12 枚練習金幣，也可以留在原地。", options:["collect","leave"] },
    { id:"shop-sale", icon:"🏷️", title:"商店特價券", text:"商店老闆送來一張 10 元優惠券，想放進背包嗎？", options:["take-coupon","leave"] },
    { id:"npc-help", icon:"🧑‍🏫", title:"島民的小忙", text:"理財導師請你幫忙整理線索，完成後送你一枚寶箱線索。", options:["help","later"] },
    { id:"small-expense", icon:"🩹", title:"小小修理費", text:"水壺蓋鬆了，修理要 5 枚金幣。你可以付費修好，也可以先詢問導師，不會扣金幣。", options:["repair","ask"] }
  ];
  const ACHIEVEMENTS = [
    { id:"shopping-graduate", name:"精打細算", icon:"🛍️", reward:10, test:s=>Boolean(s.keys?.shop) },
    { id:"forest-graduate", name:"森林學徒", icon:"🌲", reward:10, test:s=>Boolean(s.keys?.forest) },
    { id:"key-keeper", name:"雙 KEY 守護者", icon:"🗝️", reward:15, test:s=>Boolean(s.keys?.shop&&s.keys?.forest) },
    { id:"coin-hunter", name:"金幣獵人", icon:"🪙", reward:10, test:s=>(s.exploration?.collectedCoins?.length||0)>=6 },
    { id:"town-builder", name:"小鎮建築師", icon:"🏘️", reward:10, test:s=>Boolean(s.buildings?.house?.level) },
    { id:"island-explorer", name:"島嶼探險家", icon:"🧭", reward:15, test:s=>["island","shop","forest","town","castle"].every(a=>s.exploration?.visitedAreas?.includes(a)) },
    { id:"mini-master", name:"小遊戲達人", icon:"🎮", reward:25, test:s=>["coin-rush","chest-puzzle","price-match","budget-split","deal-dash"].every(id=>(s.miniGames?.[id]?.bestScore||0)>=60) }
  ];
  function rollEvent(state,date=new Date(),roll=Math.random(),pick=Math.random()) {
    const day=typeof date==="string"?date:date.toISOString().slice(0,10);
    state.exploration ||= {};
    if(state.exploration.eventDay===day)return null;
    state.exploration.eventDay=day;state.exploration.eventsToday=(state.exploration.eventsToday||0)+1;
    if(roll>=.42)return null;
    const event=EVENT_LIST[Math.min(EVENT_LIST.length-1,Math.floor(pick*EVENT_LIST.length))];
    state.exploration.pendingEvent=event.id;
    return event;
  }
  function resolveEvent(state,id,choice) {
    const event=EVENT_LIST.find(e=>e.id===id);
    if(!event||state.exploration?.pendingEvent!==id||!event.options.includes(choice))return {ok:false,reason:"這個事件已經結束。"};
    state.inventory ||= {coupons:0,clues:0};
    let reward="沒有花費金幣。";
    if(id==="red-envelope"&&choice==="collect"){state.profile.coins+=12;state.profile.xp+=5;reward="獲得 12 枚金幣和 5 EXP。";}
    if(id==="shop-sale"&&choice==="take-coupon"){state.inventory.coupons++;reward="優惠券已放進背包。";}
    if(id==="npc-help"&&choice==="help"){state.inventory.clues++;reward="獲得 1 枚寶箱線索。";}
    if(id==="small-expense"&&choice==="repair"){
      if(state.profile.coins<5)return {ok:false,reason:"金幣不足，改問導師就不用花錢。"};
      state.profile.coins-=5;reward="支付 5 枚金幣，水壺已修好。修理費也是生活預算的一部分。";
    }
    state.exploration.pendingEvent="";
    return {ok:true,reward,choice};
  }
  function updateAchievements(state) {
    state.achievements ||= {};
    const unlocked=[];
    ACHIEVEMENTS.forEach(item=>{
      if(!state.achievements[item.id]?.unlocked&&item.test(state)){
        state.achievements[item.id]={unlocked:true,unlockedAt:Date.now()};
        state.profile.coins+=item.reward;
        state.profile.xp=(state.profile.xp||0)+10;
        state.profile.level=Math.floor(state.profile.xp/100)+1;
        unlocked.push(item);
      }
    });
    return unlocked;
  }
  function rating(score,accuracy=1,timeRatio=1,completed=true) {
    const value=Math.max(0,Math.min(100,Number(score)||0))*.55+Math.max(0,Math.min(1,Number(accuracy)||0))*25+Math.max(0,Math.min(1,Number(timeRatio)||0))*10+(completed?10:0);
    return { grade:value>=90?"S":value>=80?"A":value>=70?"B":"C", value:Math.round(value), message:value>=90?"理財冒險大師！":value>=80?"規劃能力很棒！":value>=70?"穩穩進步中！":"再練習一次會更熟練！" };
  }
  function answerCastle(state,value) {
    if(!state.keys?.shop||!state.keys?.forest)return {ok:false,reason:"需要先取得兩把 KEY。"};
    state.exploration ||= {};
    if(state.exploration.castleSolved)return {ok:true,solved:true,stage:5};
    const stage=Math.max(0,Math.min(4,Number(state.exploration.castleProgress)||0));
    const answers=["40","200","12","50","safe"];
    if(String(value)!==answers[stage])return {ok:false,stage,reason:stage===4?"近期要用的錢，應先放在安全且容易取用的地方。":"把題目中的金額列式計算，再試一次。"};
    state.exploration.castleProgress=stage+1;
    if(stage===4){
      state.exploration.castleSolved=true;
      state.exploration.openedChests ||= [];
      if(!state.exploration.openedChests.includes("final-treasure"))state.exploration.openedChests.push("final-treasure");
    }
    const lessons=["35 + 25 = 60；100 − 60 = 40。","300 − 100 = 200 元。","(售價 12 − 成本 8) × 3 份 = 12 元利潤。","35 + 40 + 25 = 100；150 − 100 = 50 元。","近期需要的錢適合保留在安全、容易取用的地方。"];
    return {ok:true,solved:stage===4,stage:stage+1,reason:lessons[stage]};
  }
  function achievementList(state){return ACHIEVEMENTS.map(item=>({...item,unlocked:Boolean(state.achievements?.[item.id]?.unlocked)}));}
  window.MoneyQuestMeta={events:EVENT_LIST,achievements:ACHIEVEMENTS,rollEvent,resolveEvent,updateAchievements,rating,answerCastle,achievementList};
})();
