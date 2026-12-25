# time-dial 接手紀錄

## 目標與使用情境
- 專案路徑：`C:\projects\webApp\time-dial`（獨立 Git 倉，預設分支 `main`）
- 目標族群：台灣國小一～六年級學生、陪讀家長與老師（並支援完整 18 語系）
- 裝置優先順序：一般全裝置工具（行動裝置單指拖曳優先，桌面滑鼠與鍵盤完整可用）
- R053 分享歸類：**主頁放置「分享題目」按鈕**（支援 `#mode=...&t=...&start=...&end=...` URL Hash 出題／派題）
- 產品核心：實體齒輪連動撥針鐘面（非報時器）、5 分鐘刻度環切換、12/24 時制切換、60 進位經過時間軸＋鐘面扇形弧雙向連動＋湊整拆解步驟、三大練習模式（看鐘回答／撥針出題／經過時間）。

## 預覽編號與 Beta 狀態
- `version.js`：`const RELEASE = 'v001';`（符合三位數標準格式供 `sw.js`/`history.mjs` 數值解析）
- 畫面頁首顯示：`v001 · Beta by TaiOne`（`v001 · Beta` 與 `by TaiOne` 同列純文字、不可點擊）
- 本版經使用者全自動授權直接首發 `v001 · Beta`；日後轉正式版（移除 `Beta` 標記）前須通過 5 角色黑盒假人驗貨（Persona QA）。

## 檔案分工、資料保存與離線機制
- `clock-engine.js`：純齒輪比例數學、跨 12 點拖曳、60 進位經過時間與湊整拆解、SVG 弧線路徑、題庫生成與 URL Hash 白名單編解碼（可於 Node 直接單測）。
- `app.js`：SVG 互動鐘面、拖曳與鍵盤操作、WebAudio 滴答音、60 進位時間軸、三練習模式、URL Hash 載入、全域錯誤逃生與 `localStorage`（`schemaVersion: 1`，鍵名 `time-dial.prefs`、`time-dial.language`）。
- `locales.js`：完整 18 語系翻譯。
- `sw.js` / `site.js` / `download.js` / `versions.js`：瀏覽器自動查版與安裝版手動更新隔離、GoatCounter（`/time-dial/` 正式站限定）、`Ctrl+S / ⌘S` 離線單檔下載、按需歷史版本清單。
- `offline.html`：由 `node tools/offline.mjs` 建置之零外部依賴單檔離線版（僅放行 `#feedback` 與 `#otherApps` 精準外連）。
- `icons/app-{180,192,512}.png`：由 `tools/icons.mjs` 2x 超採樣純 Node 繪製之無印風格鐘面圖示。

## 本機預覽、測試與發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs tools/clock-engine.test.mjs
node tools/preview.mjs
```
在 `C:\projects\webApp\webapp-kit` 執行靜態與煙霧檢查：
```sh
node tools/stability-lint.mjs time-dial
node tools/stability-smoke.mjs time-dial
```
發布與投遞箱登記：
```sh
node tools/gh-throttle.mjs acquire --wait 180 --owner "builder-time-dial"
node tools/publish-app.mjs time-dial --publish --queue
```

## GitHub 儲存庫、Pages 與清單狀態
- 儲存庫：`https://github.com/peterkuo/time-dial`（**尚未建立** — 本機已提交於 `main`，待 `gh-throttle` 冷卻解除後建立與推送）
- 阻礙原因：`2026-12-25T10:21Z`、`10:47Z`、`11:20Z` 連續三次遇共用 `gh-throttle`（`createRepository`）全帳號次級速率冷卻（最新冷卻至 `2026-12-25T11:50:42.269Z`，來源 `builder-times-grid`）。依共用節流規範不繞過、不硬闖。
- Local 測試清單：**已登記**（`time-dial` / 「撥撥認時鐘」，於 `webapp-kit` 執行 `catalog.mjs --add` 成功）
- 正式網址（建倉啟用 Pages 後）：`https://peterkuo.github.io/time-dial/`
- 公開目錄登記：待建倉推送與 Pages 上線後執行 `--publish --queue` 排入 `webApps` 投遞箱佇列。
- 歷史版本：`history/index.json` 首版為 `[]`（符合 R009）。

## 一鍵續發指令（冷卻解除後執行）
```powershell
Set-Location "C:\projects\webApp\webapp-kit"
node tools/gh-throttle.mjs acquire --wait 600 --owner "builder-time-dial"
Set-Location "C:\projects\webApp\time-dial"
gh repo create peterkuo/time-dial --public --description "Gear-coupled analog clock and 60-base elapsed time bar for elementary school learners. Works offline." --homepage "https://peterkuo.github.io/time-dial/" --source . --remote origin --push
gh api -X POST repos/peterkuo/time-dial/pages -f build_type=legacy -f "source[branch]=main" -f "source[path]=/"
Set-Location "C:\projects\webApp\webapp-kit"
node tools/publish-app.mjs time-dial --publish --queue
node tools/catalog.mjs --refresh
```

## 驗證狀態與已知限制
- **已通過自動化驗收（2026-12-25）**：
  - `node --test tools/verify.mjs tools/clock-engine.test.mjs`：25/25 通過
  - `node tools/stability-lint.mjs time-dial`：0 error(s), 0 warn(s)
  - `node tools/stability-smoke.mjs time-dial`：5/5 通過
  - 深度無頭瀏覽器驗證（`1280x800` / `390x844` / `de` / `ar` RTL / URL Hash 出題 / 60 進位經過時間弧與拆解 / `file://` 離線單檔 / R042 & `#feedback` 連結）：全過，零 `console.error` / `pageerror`，手機零 `<40px` 小按鈕
  - 截圖人工檢視後已修正 4 項幾何細節（5 分鐘刻度外移零重疊、分針握環錯開 `12`、經過扇形弧內縮不蓋刻度、時間軸起訖滑塊上下錯落防重疊），並重跑全部驗證通過
- 待實機驗證項目：iPhone / iPad Safari 單指拖曳分針與安全區頂部留白、實體手機靜音開關下之 WebAudio 表現、主畫面獨立安裝模式之手動更新切換。
- 已知限制：`v001 · Beta` 本機已完全就緒，僅待 GitHub `createRepository` 冷卻解除後執行上述一鍵續發指令完成遠端建倉與公開目錄登記。
