# 拾頁｜前端模擬版

依《最終系統規格書》完成的響應式前端。本階段不連接 Firebase、Google Authentication、Cloud Firestore 或外部 AI API；登入按鈕、收藏資料與資料存取皆為本機模擬服務。

## 本機預覽

需要 Node.js。於此資料夾執行：

```powershell
node server.js
```

再開啟 <http://127.0.0.1:8000>。以「使用 Google 帳號登入」進入模擬帳號。按 Ctrl+C 停止伺服器。

## GitHub Pages

專案使用 GitHub Actions 發布靜態檔案。將 repository 的 Pages 建置來源設為 **GitHub Actions**，推送至 `main` 分支後會自動部署。部署網址為 <https://summerain-88.github.io/20261204/>。

工作流程位於 `.github/workflows/pages.yml`。部署只發布前端檔案；不會發布本機規格 PDF、規劃 PDF 或需求 DOCX。

## 已實作的前端流程

- 登入前不載入或顯示收藏；登入／登出、錯誤回饋與模擬使用者狀態。
- 收藏新增、檢視、編輯、開啟、常用切換與搜尋。搜尋標題、網址、網域、資料夾、標籤及備註，標題／網址相符結果優先。
- 網址前後空白處理、自動補上 HTTPS、只接受 HTTP／HTTPS、預設連接埠標準化及重複檢查；保留路徑、查詢參數與片段。
- 最多兩層資料夾，支援建立、重新命名、排序、刪除及刪除前選擇移轉位置；每筆收藏可使用多個標籤與備註。
- 首頁常用清單最多 10 筆，支援加入、移除與上／下排序，並顯示最近收藏。
- 瀏覽器書籤 HTML 本機解析、匯入預覽、重複／無效項目統計與確認後匯入；前兩層路徑轉為資料夾，更深層路徑轉為以 `/` 分隔的標籤，分批顯示進度及結果摘要。
- 收藏移至回收桶時設定 30 天期限；可還原或經二次確認後立即永久刪除。模擬服務於登入時清除已到期項目；正式版本仍需由伺服器端排程 Cloud Function 執行。
- 320 CSS px 起的手機版面、底部快速導覽、觸控友善操作、離線提示、載入／成功／錯誤／空狀態回饋。

## 模擬資料與 Firebase 串接

模擬資料寫入瀏覽器 localStorage 的 `shiye-mock-v2-demo-user-01` 專用鍵。此版本不讀取、不遷移舊版 `shiye-web-organizer-v1` 原型資料，也不會將資料上傳。資料存取集中在 `src/mock-store.js`，網址、搜尋、資料夾路徑及匯入解析邏輯位於 `src/core.js`；未來可用 Firebase repository 與 Auth adapter 取代模擬服務。

本地模擬登入不是 Google 驗證，也不能提供跨裝置同步或 UID 安全隔離；瀏覽器端模擬的到期清理不等於正式排程服務。
