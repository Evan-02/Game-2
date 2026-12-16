# GitHub Pages 部署

目前 `profchwu/Game2c` 是空的公開 Repository。連線帳號對它只有讀取權限，所以此工作階段無法建立首次提交或啟動 Pages 部署。以下步驟會將本資料夾推送到 `main`，之後由 GitHub Actions 自動部署。

## 初次部署（Windows PowerShell）

1. 使用目前的 `C:\Godot\MoneyQuest` 專案資料夾，或解壓本套件。
2. 在 PowerShell 執行以下命令：

```powershell
$source = 'C:\Godot\MoneyQuest'
git clone https://github.com/profchwu/Game2c.git C:\Godot\Game2c-deploy
Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination 'C:\Godot\Game2c-deploy' -Recurse -Force
Set-Location 'C:\Godot\Game2c-deploy'
git add -A
git commit -m "Deploy Money Quest MVP"
git branch -M main
git push -u origin main
```

3. 在 GitHub 開啟 `profchwu/Game2c` 的 **Settings → Pages → Build and deployment**，將 Source 設為 **GitHub Actions**。
4. 開啟 **Actions**，確認 `Deploy static Money Quest to GitHub Pages` 工作成功。完成後網址為 <https://profchwu.github.io/Game2c/>。

部署工作流程會先執行 `node --test tests/*.test.cjs`，再把首頁、樣式、執行期 JavaScript、本機 Three.js ES module（含其 MIT 授權）與四張必要場景圖整理到 `_site` 上傳。Blender 原始模型、工具、測試與開發文件不會進入 Pages 網站 artifact。工作流程 Action 已固定至完整 commit SHA，並停用 checkout credential persistence。

如果 `git clone` 對空 Repository 無法完成，改用以下方式建立本機 clone：

```powershell
$source = 'C:\Godot\MoneyQuest'
New-Item -ItemType Directory -Path 'C:\Godot\Game2c-deploy'
Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination 'C:\Godot\Game2c-deploy' -Recurse -Force
Set-Location 'C:\Godot\Game2c-deploy'
git init -b main
git add -A
git commit -m "Deploy Money Quest MVP"
git remote add origin https://github.com/profchwu/Game2c.git
git push -u origin main
```

## 後續更新

將更新後檔案複製到本機 clone，執行 `git add -A`、`git commit -m "Update Money Quest"`、`git push`。每次推送至 `main` 都會觸發 Pages 工作流程。部署後若顯示舊版本，可重新整理或清除瀏覽器快取。

網站是純靜態 HTML/CSS/JavaScript，不需要 Godot 匯出、npm 安裝或絕對路徑。場景圖與 Three.js 模組使用相對路徑；音效由瀏覽器 Web Audio 合成。`.blend`/`.glb` 保留作為美術來源；自由探索場景由 Three.js 幾何即時繪製。WASD／方向鍵或手機觸控搖桿移動，滑鼠拖曳／觸控或 Q／R 旋轉鏡頭；城堡需持有兩把 KEY，完成三道題後開箱，進度保存在瀏覽器。推薦用 HTTP 靜態伺服器執行 ES module，`file://` 下會使用 Canvas 備援。
