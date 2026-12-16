/* Five small, replayable financial-literacy game mechanics. */
(function () {
  "use strict";
  const DEFINITIONS = [
    { id:"coin-rush", name:"金幣收集", icon:"🪙", duration:35, requires:[], description:"移動角色收集散落金幣，和倒數計時賽跑。" },
    { id:"chest-puzzle", name:"寶箱解謎", icon:"🧩", duration:60, requires:["vault"], description:"讀懂價格線索，輸入正確的找零數字。" },
    { id:"price-match", name:"價格配對", icon:"🏷️", duration:50, requires:["shop"], description:"把商品拖到正確價格牌，也可點選完成配對。" },
    { id:"budget-split", name:"預算分配", icon:"📊", duration:60, requires:["bank"], description:"分配 500 枚金幣給食物、生活用品、娛樂和儲蓄。" },
    { id:"deal-dash", name:"真假優惠", icon:"⚡", duration:25, requires:["shop","park"], description:"快速比較標價與折扣，選出真正划算的價格。" }
  ];
  const PRICE_ITEMS = [
    { id:"bread", name:"麵包", icon:"🍞", price:20 },
    { id:"milk", name:"牛奶", icon:"🥛", price:35 },
    { id:"water", name:"飲用水", icon:"💧", price:15 },
    { id:"pencils", name:"鉛筆組", icon:"✏️", price:30 }
  ];
  const DEALS = [
    { prompt:"同一盒餅乾原價 100 元，哪個優惠付得比較少？", a:"打 8 折（付 80 元）", b:"折價 10 元（付 90 元）", correct:"a", explain:"100 × 0.8 = 80 元，比 90 元少。" },
    { prompt:"兩本筆記本各 40 元，哪個選擇總價較低？", a:"第二本半價（共 60 元）", b:"兩本合計折 10 元（共 70 元）", correct:"a", explain:"第二本半價時，40 + 20 = 60 元。" },
    { prompt:"商品原價 150 元，哪個折扣後較便宜？", a:"折價 20 元（130 元）", b:"打 9 折（135 元）", correct:"a", explain:"150 - 20 = 130 元，比 135 元低。" },
    { prompt:"兩瓶水原價各 25 元，哪種買法較省？", a:"買一送一，付 25 元", b:"第二瓶 5 折，付 37.5 元", correct:"a", explain:"買一送一共 25 元；第二瓶半價共 37.5 元。" },
    { prompt:"原價 200 元的書，哪個折扣後較低？", a:"打 85 折（170 元）", b:"折價 25 元（175 元）", correct:"a", explain:"200 × 0.85 = 170 元，比 175 元少。" }
  ];
  const COIN_POSITIONS = [{x:1,y:1,value:1},{x:6,y:1,value:2},{x:3,y:2,value:1},{x:7,y:4,value:3},{x:2,y:5,value:2},{x:5,y:7,value:1},{x:0,y:6,value:3},{x:6,y:6,value:2}];
  function lockedReason(state,game){const missing=game.requires.filter(id=>!(state.buildings?.[id]?.level>0));return missing.length?`先建造${missing.map(id=>({shop:"小鎮商店",bank:"小鎮銀行",park:"綠意公園",vault:"神秘金庫"}[id])).join("和")}。`:"";}
  function begin(id,now=Date.now()){
    const def=DEFINITIONS.find(g=>g.id===id);if(!def)return null;
    return {id,startedAt:now,timeLeft:def.duration,complete:false,score:null,attempts:0,correct:0,
      coinsRemaining:COIN_POSITIONS.map((p,i)=>({id:`rush-${i}`,x:p.x,y:p.y,value:p.value})),player:{x:4,y:4},points:0,
      puzzleAnswer:"",assignments:{},selectedItem:"",budget:{food:0,living:0,fun:0,save:0},dealIndex:0,feedback:"",correctItems:[]};
  }
  function moveCoin(session,dx,dy){
    if(!session||session.id!=="coin-rush"||session.complete)return {ok:false};
    session.player.x=Math.max(0,Math.min(7,session.player.x+Math.sign(dx)));
    session.player.y=Math.max(0,Math.min(7,session.player.y+Math.sign(dy)));
    const at=session.coinsRemaining.findIndex(c=>c.x===session.player.x&&c.y===session.player.y);
    if(at>=0){const [coin]=session.coinsRemaining.splice(at,1);session.correct++;session.attempts++;session.points+=coin.value;session.correctItems.push(coin.id);session.feedback=`撿到 ${coin.value} 分金幣！繼續找下一枚。`;}
    if(session.coinsRemaining.length===0)session.complete=true;
    return {ok:true,collected:at>=0,finished:session.complete};
  }
  function answerPuzzle(session,answer){
    if(session?.id!=="chest-puzzle"||session.complete)return {ok:false};
    session.attempts++;session.puzzleAnswer=String(answer).trim();
    const correct=session.puzzleAnswer==="32";session.correct=Number(correct);session.complete=true;
    session.feedback=correct?"正確！50 元付 18 元，找回 32 元。":"再想想：50 − 18 等於多少？答案是 32 元。";
    return {ok:true,correct,explain:"小心算總額、找零和折扣，數字線索能幫你解開寶箱。"};
  }
  function matchPrice(session,itemId,price){
    if(session?.id!=="price-match"||session.complete)return {ok:false};
    const item=PRICE_ITEMS.find(i=>i.id===itemId);if(!item||Number(session.assignments[itemId])===item.price)return {ok:false};
    session.assignments[itemId]=Number(price);session.attempts++;
    session.correct=PRICE_ITEMS.filter(i=>Number(session.assignments[i.id])===i.price).length;
    const correct=Number(price)===item.price;
    session.feedback=correct?`${item.name}配對正確！`:`這個價格不對，再看一下${item.name}的標價。`;
    if(session.correct===PRICE_ITEMS.length)session.complete=true;
    return {ok:true,correct,finished:session.complete};
  }
  function setBudget(session,key,value){
    if(session?.id!=="budget-split"||session.complete||!(key in session.budget))return false;
    const amount=Math.max(0,Math.min(500,Math.round(Number(value)||0)));
    session.budget[key]=amount;return true;
  }
  function submitBudget(session){
    if(session?.id!=="budget-split"||session.complete)return {ok:false};
    const b=session.budget,total=Object.values(b).reduce((a,n)=>a+n,0);
    if(total!==500)return {ok:false,reason:`目前合計 ${total} 元，還差 ${500-total} 元。`};
    session.attempts=5;
    session.correct=Number(b.food>=100&&b.food<=220)+Number(b.living>=80&&b.living<=150)+Number(b.fun<=100)+Number(b.save>=150)+1;
    session.complete=true;
    session.feedback=`分配完成：食物 ${b.food}、生活用品 ${b.living}、娛樂 ${b.fun}、儲蓄 ${b.save}。`;
    return {ok:true,correct:session.correct,total};
  }
  function answerDeal(session,choice){
    if(session?.id!=="deal-dash"||session.complete)return {ok:false};
    const deal=DEALS[session.dealIndex];if(!deal)return {ok:false};
    session.attempts++;const correct=choice===deal.correct;if(correct)session.correct++;
    session.feedback=`${correct?"✅ 答對了！":"💡"} ${deal.explain}`;
    session.dealIndex++;
    if(session.dealIndex>=DEALS.length)session.complete=true;
    return {ok:true,correct,feedback:session.feedback,finished:session.complete};
  }
  function evaluate(session){
    if(!session)return 0;
    if(session.id==="coin-rush")return Math.round(session.points/COIN_POSITIONS.reduce((sum,coin)=>sum+coin.value,0)*100);
    if(session.id==="chest-puzzle")return session.correct?100:0;
    if(session.id==="price-match")return Math.round(session.correct/PRICE_ITEMS.length*100);
    if(session.id==="budget-split"){
      const b=session.budget,sum=Object.values(b).reduce((a,n)=>a+n,0);
      return (sum===500?40:0)+(b.food>=100&&b.food<=220?15:0)+(b.living>=80&&b.living<=150?15:0)+(b.fun<=100?10:0)+(b.save>=150?20:0);
    }
    if(session.id==="deal-dash")return Math.round(session.correct/DEALS.length*100);
    return 0;
  }
  function finishByTime(session){if(!session||session.complete)return false;session.timeLeft=0;session.complete=true;session.feedback="時間到囉！看看完成了幾個理財挑戰。";return true;}
  window.MoneyQuestMinigames={definitions:DEFINITIONS,priceItems:PRICE_ITEMS,deals:DEALS,coinPositions:COIN_POSITIONS,lockedReason,begin,moveCoin,answerPuzzle,matchPrice,setBudget,submitBudget,answerDeal,evaluate,finishByTime};
})();
