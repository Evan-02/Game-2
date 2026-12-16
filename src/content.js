(function () {
  const shopItems = [
    { id: "pencils", name: "鉛筆組", icon: "✏️", price: 30, kind: "need", context: "明天上課要寫作業，鉛筆剛好用完了。" },
    { id: "notebook", name: "筆記本", icon: "📒", price: 50, kind: "need", context: "明天要帶一本筆記本上課。" },
    { id: "bottle", name: "水壺", icon: "🧴", price: 40, kind: "need", context: "今天忘了帶水壺，放學前需要喝水。" },
    { id: "toy", name: "玩具車", icon: "🚗", price: 90, kind: "want", context: "家裡已經有玩具車，這台是看到新款很想買。" },
    { id: "candy", name: "糖果", icon: "🍬", price: 25, kind: "want", context: "想吃甜甜的零食，不是今天一定要買的東西。" },
    { id: "stickers", name: "貼紙包", icon: "🌟", price: 20, kind: "want", context: "貼紙很可愛，但這次上課沒有要用到。" }
  ];

  const forestQuestions = [
    {
      id: "goal",
      prompt: "你想在兩週後買一本 180 元的書，哪個做法最能幫你準備好？",
      answers: ["先訂下目標，再分次存錢", "把錢都花掉，到了再看看", "把全部的錢放進會大起大落的投資"],
      correct: 0,
      explain: "先設定目標並分次儲蓄，能知道還差多少，也比較不會把目標金額花掉。"
    },
    {
      id: "risk",
      prompt: "模擬投資一片果園，可能出現什麼結果？",
      answers: ["一定會賺錢", "可能增加，也可能減少，沒有保證", "放越多錢就一定越安全"],
      correct: 1,
      explain: "投資結果會變動，有機會增加，也可能減少；不要把模擬結果當成保證。"
    },
    {
      id: "balance",
      prompt: "如果把所有存款都放進一種可能大幅變動的投資，最大的問題是什麼？",
      answers: ["完全沒有問題，因為投資只會上漲", "需要用錢時，可能剛好遇到價值減少", "投資越集中，損失就越不可能發生"],
      correct: 1,
      explain: "把所有錢放在同一個會變動的地方，遇到需要用錢或價值下跌時比較難應付。"
    }
  ];

  window.MoneyQuestContent = { shopItems, forestQuestions, shopBudget: 200, forestBudget: 500 };
})();
