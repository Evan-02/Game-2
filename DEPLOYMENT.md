# GitHub Pages 部署

目標儲存庫為 https://github.com/profchwu/Game2c 。預定網址為 https://profchwu.github.io/Game2c/ 。

以具備該儲存庫寫入權限的帳號登入，將本資料夾內容（含 `.github` 與 `.nojekyll`）提交至 `main`。在 Settings → Pages → Build and deployment 選 GitHub Actions。至 Actions 確認 Deploy static Money Quest to GitHub Pages 成功後，再開啟網址。

網址可加上 `?v=提交SHA前七碼` 作為版本標記。此參數不會啟動部署。部署成功後可使用指向上述網址的 QR Code。

工作流程會先執行 `node --test tests/*.test.cjs`，再發布執行所需的程式、圖像與 GLB。Blender 原始檔、測試及開發工具不會進入網站 artifact。
