# Money Quest 資安與隱私稽核

稽核日期：2026-12-13  
目標：`profchwu/Game2c` 與其待部署來源 `MoneyQuest`

## 範圍與限制

- 遠端 Repository metadata、預設分支與公開頁面狀態。
- `index.html`、`src/`、CSS、Pages 工作流程、Blender 生成腳本、PNG/GLB/Blend 資產與測試。
- 以靜態檢查、敏感字串掃描、PNG chunk 解析及 Node 內建測試檢查；沒有執行商用 SAST、惡意程式掃描器或人工逐面檢查每個 Blender 網格。
- 遠端 Repository 當時為空（size 0，Contents API 回報 empty repository），因此沒有可檢查的遠端檔案或設定；GitHub 連線帳號只有讀取權限，無法替遠端套用修正或部署。

## 發現與修正

| 風險 | 發現 | 修正 |
| --- | --- | --- |
| 中 | Pages 工作流程原本把整個 Repository 當作公開網站 artifact，會附帶 Blender 原始資產、測試與開發檔。 | 建立 `_site` staging，只發布首頁、CSS、執行期 JS 與四張必要場景圖。 |
| 中 | GitHub Actions 使用可移動的版本標籤，且 checkout 預設保留認證。 | 固定至官方已驗證版本的完整 commit SHA，checkout 設 `persist-credentials: false`；保留部署所需的最小 workflow permissions，部署前先執行測試。SHA 與版本以官方 release 核對：[checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1)、[configure-pages v6.0.0](https://github.com/actions/configure-pages/releases/tag/v6.0.0)、[upload-pages-artifact v5.0.0](https://github.com/actions/upload-pages-artifact/releases/tag/v5.0.0)、[deploy-pages v5.0.1](https://github.com/actions/deploy-pages/releases/tag/v5.0.1)。 |
| 低 | 四張場景 PNG 含 Blender 輸出時間、scene/camera 名稱與 EXIF chunk；未發現 GPS 或作者識別資料。 | 移除現有 PNG 的 `eXIf`、`tEXt` 等中繼資料，並在 Blender 生成腳本加入相同清理。 |
| 中 | 本機 `localStorage` 值直接進入 HTML 模板前，部分數字欄位沒有型別／範圍保護；被手動竄改的存檔可能破壞 UI 或造成標記插入。 | 存檔載入時將分數、金幣、經驗、物品數、KEY、探索區域及位置正規化並限制範圍；新增竄改存檔測試。 |
| 低 | Blender `.blend1` 自動備份會與專案一同出現。 | 新增 `.gitignore`，忽略 Blender 備份、常見本機憑證與建置輸出；保留 `.blend` 與 `.glb` 原始美術資產。 |

## 隱私檢查結果

- 沒有找到密碼、API token、私鑰、電子郵件或電話號碼樣式的資料。
- 遊戲程式沒有分析追蹤、廣告 SDK、外連執行期腳本、`fetch`、XHR、Beacon 或 WebSocket。
- 遊戲不收集帳號或個人資料。遊玩進度和音效偏好僅存於玩家目前瀏覽器的 `localStorage`；使用者可以用「重設遊戲」清除遊戲存檔。
- 四個 GLB 模型沒有外部圖片 URI；Blend binary 字串檢查沒有發現絕對 Windows 使用者路徑、電子郵件或外部 URL。
- 加入同源 CSP（不允許 inline script/style、外部 script/影像、object 或非同源連線）及 `no-referrer`。目前 workflow 沒有設定 response headers 的伺服器步驟，因此以 HTML meta policy 設定瀏覽器支援的部分；實際部署後的 response headers 尚待驗證。

## 驗證

- `node --test tests/*.test.cjs`：32 項測試通過。
- 已檢查新 Pages artifact 的來源路徑和 action SHA 格式，並以 PNG chunk test 確認四張場景圖不再含 EXIF/文字 metadata。
- 尚未能完成遠端修補或部署，因 Repository 空白且帳號無 push 權限；部署後的安全標頭與瀏覽器實際呈現也尚未驗證。

## 2026-12-14 升級複核

- 新增的 3D runtime 使用 Three.js 0.187.0，程式與 MIT 授權檔都放在 `src/vendor/three/`，由 Pages workflow 一併部署；沒有 CDN、遙測、第三方連線或外部模型 URI。
- CSP 保持 `script-src 'self'`；動態模組只載入專案內的相對路徑。頁面仍只將進度存於目前瀏覽器的 `localStorage`。
- 本次 `node --test tests/*.test.cjs`：40 項通過。以本機 HTTP 瀏覽器完成兩關、雙 KEY、最終城堡與結算流程；手機觸控版仍需在實際行動裝置確認手感及效能。
