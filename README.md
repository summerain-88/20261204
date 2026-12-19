# 拾頁｜Firebase Web app

依《最終系統規格書》完成的響應式前端，使用 Firebase Authentication 的 Google 登入，以及 Cloud Firestore 保存每位使用者的收藏與資料夾。

## 本機預覽

需要 Node.js。於此資料夾執行：

```powershell
node server.js
```

再開啟 <http://127.0.0.1:8000>，使用 Google 帳號登入。按 Ctrl+C 停止伺服器。

## GitHub Pages

專案使用 GitHub Actions 發布靜態檔案。將 repository 的 Pages 建置來源設為 **GitHub Actions**，推送至 `main` 分支後會自動部署。部署網址為 <https://summerain-88.github.io/20261204/>。

工作流程位於 `.github/workflows/pages.yml`。部署只發布前端檔案；不會發布本機規格 PDF、規劃 PDF 或需求 DOCX。

## 已實作的前端流程

- 登入前不載入或顯示收藏；Google 登入／登出、錯誤回饋與登入狀態恢復。
- 首次使用時顯示列點式網站導覽，逐步切換至相關頁面並框選重點；首頁各區塊會在同一步驟中輪流高亮，有資料夾時才標示快速分類。可從側欄或使用小提醒再次開啟；顯示狀態保存在本機瀏覽器，不增加 Firebase 讀寫。
- 收藏新增、檢視、編輯、開啟、常用切換與搜尋。搜尋標題、網址、網域、資料夾、標籤及備註，標題／網址相符結果優先。
- 網址前後空白處理、自動補上 HTTPS、只接受 HTTP／HTTPS、預設連接埠標準化及重複檢查；保留路徑、查詢參數與片段。
- 最多兩層資料夾；資料夾管理可搜尋名稱與完整路徑、重新命名或刪除。列表可依自訂順序、名稱或建立時間排序；自訂順序可在列表中拖曳調整。
- 建立資料夾時可從十二種圖示中選擇；圖示會隨資料夾同步，顯示在資料夾列表、首頁快速分類及管理清單。既有資料夾會使用預設資料夾圖示。
- 所有網頁以五欄資料夾方格瀏覽，點入後可檢視並新增子資料夾；收藏標籤不會建立資料夾，網頁可選擇依第一個標籤、最近收藏、標題或最近開啟排序。
- 首頁常用清單最多 10 筆，支援加入、移除、上／下按鈕與拖曳自由排序，並以雙欄顯示最近收藏及快速分類。
- 常用網頁首頁提供快速分類入口；回憶頁依設定門檻列出久未開啟收藏，並顯示歷史同日收藏。
- 偏好設定可切換淺色／深色、七種整體主色與卡片密度，管理久未開啟提醒門檻；設定仍保存在目前瀏覽器。收藏標籤在編輯收藏時維護，並用於網頁排序與搜尋。
- 瀏覽器書籤 HTML 本機解析、匯入預覽、重複／無效項目統計與確認後匯入；前兩層路徑轉為資料夾，更深層路徑轉為以 `/` 分隔的標籤，分批顯示進度及結果摘要。
- 收藏移至回收桶時設定 30 天期限；可還原或經二次確認後立即永久刪除。登入時會清除已到期項目；若要在使用者未登入期間自動清除，仍需伺服器排程。
- 320 CSS px 起的手機版面、底部快速導覽、觸控友善操作、離線提示、載入／成功／錯誤／空狀態回饋。

## Firebase 設定

Firebase 專案預設值位於 `.firebaserc`，Web SDK 與 Google Authentication 初始化位於 `src/firebase.js`，雲端資料操作位於 `src/firebase-store.js`。由於本專案以原生瀏覽器模組和靜態伺服器運作，Firebase SDK 從官方 CDN 載入。每個使用者的資料分別存放在 `users/{uid}/folders` 和 `users/{uid}/bookmarks`；`firestore.rules` 限制每個帳號只能存取自己的資料。

首次登入會開啟空白的雲端空間。先前存在瀏覽器 `localStorage` 的模擬收藏不會自動上傳；如要保留，請先使用網站的書籤 HTML 匯入功能。

Firestore 設定採 Enterprise Native Mode，資料區域為 `asia-east1`（台灣），資料庫 ID 為 `web-library-data`。Google 登入提供者已啟用，`localhost` 與 `summerain-88.github.io` 也已在 Firebase Authentication 的授權網域清單中。Firestore 資料庫 `web-library-data` 已建立，並已發布 `firestore.rules`。
