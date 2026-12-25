# time-dial 專案規則

此為獨立的 GitHub Pages Web App（公開顯示名稱：**撥撥認時鐘** / **Time Dial**）。先讀共用規範 `../webapp-kit/AGENTS.md` 及其共用章節，或備援快照 [WEBAPP-RULES.md](docs/WEBAPP-RULES.md)。本專案具體定位與例外如下。用繁體中文（台灣）溝通。

- 開工前依序讀 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（先讀第一、二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 狀態。
- 本專案目前為 **`v001 · Beta`**（`version.js` 嚴格保持 `const RELEASE = 'v001';` 供 `sw.js` / `history.mjs` 數值解析，頁首 `#version` 顯示 `v001 · Beta` 與純文字 `by TaiOne`）。
- 分享按鈕（R053）：因支援 URL Hash 出題／派題，歸類為「互動／帶參數設定型工具」，置於主畫面控制列，不藏於說明頁。
- 離線外部連結白名單：`tools/verify.mjs` 與 `tools/history.mjs` 僅精準放行：
  1. `https://peterkuo.github.io/webApps/feedback/?...`（全站意見許願箱）
  2. `https://peterkuo.github.io/webApps/`（R042 說明底部「查看 TaiOne 的其他應用程式 ↗」）
- 音效規則：僅於使用者操作撥針／播放經過動畫／檢查答案時播放極短 WebAudio 脈衝，零無聲音訊防休眠，且於 `visibilitychange` 隱藏分頁時自動 `suspend()`。
- 測試指令：`node --test tools/verify.mjs tools/clock-engine.test.mjs`，發布前併行執行 `../webapp-kit/tools/stability-lint.mjs time-dial` 與 `stability-smoke.mjs time-dial`。
- 公開發布採投遞箱模式：`node tools/publish-app.mjs time-dial --publish --queue`（於 `webapp-kit` 目錄執行，避免併發搶 `webApps` 鎖）。
