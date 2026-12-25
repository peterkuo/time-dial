# time-dial 素材與授權

起始程式、通用翻譯與工具來自本機 webapp-kit，包含既有 MIT 授權的共用部分，保留原聲明。客製鐘面圖示由 `tools/icons.mjs` 以純 Node.js 幾何演算法繪製，音效由瀏覽器原生 WebAudio 即時合成（無外部音訊檔），使用系統字型。TaiOne 僅作個人筆名，商標已查核過，不再重複查核。

| 內容與來源 | 權利人與授權 | 修改與散布條件 | 聲明位置及查核日期 |
| --- | --- | --- | --- |
| `clock-engine.js`、`app.js`、`style.css`、`index.html`、`locales.js` | TaiOne / MIT License | 允許修改與再散布，須保留 MIT 聲明 | `LICENSE`、`offline.html`（2026-12-25） |
| `icons/app-180.png`、`app-192.png`、`app-512.png`（由 `tools/icons.mjs` 自製） | TaiOne / MIT License | 自製幾何圖形，無第三方素材 | `tools/icons.mjs`（2026-12-25） |
| WebAudio 齒輪滴答與提示音 | 即時振盪器合成 | 無第三方音檔 | `app.js`（2026-12-25） |
| 通用範本與工具（`sw.js`、`site.js`、`download.js`、`versions.js`、`tools/*`） | TaiOne（webapp-kit）/ MIT License | 沿用共用規範範本 | `LICENSE`（2026-12-25） |

## 歷史版本

每次封存核對原版 LICENSE、第三方素材與再散布條件，保留原始署名及完整授權。封存自乾淨的單檔，為隔離偏好、限制連線與下載加入必要程式，未新增外部服務。歷史檔不載入統計，排除重大風險版時也要撤下檔案。

## 瀏覽統計（2026-12-25）

正式站以 [GoatCounter 計數端點](https://www.goatcounter.com/help/pixel) 統計連線瀏覽。未散布第三方統計程式。固定路徑 `/time-dial/` 和固定標題 `time-dial`，排除網址參數、雜湊出題參數、操作與輸入。服務會處理 IP 與瀏覽器資訊以辨識工作階段。見[隱私說明](https://www.goatcounter.com/help/privacy)和[使用條款](https://www.goatcounter.com/help/terms)。公開說明見 README，下載版不啟用。
