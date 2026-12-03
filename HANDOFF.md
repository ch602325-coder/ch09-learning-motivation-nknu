# 專案交接文件：CH09 學習動機｜教育心理學數位學習平台

## 1. 線上環境與 Netlify 資訊
- **正式網址**：https://ch09-learning-motivation-nknu.netlify.app
- **Netlify 管理後台**：https://app.netlify.com/projects/ch09-learning-motivation-nknu
- **Netlify Site Name**：`ch09-learning-motivation-nknu`
- **Netlify Site ID**：`9b6edcbd-0eff-478a-9844-a639403c7eee`
- **所屬 Netlify 帳號**：`pair.nknu@gmail.com`（國立高雄師範大學閱讀評量與教學中心’s team）
- **專案可見度**：Public（公開）

## 2. 專案結構
- `netlify.toml` — Publish 目錄為 `public`，Functions 目錄為 `netlify/functions`（esbuild）
- `public/index.html` — 前台單頁應用（Tailwind CSS CDN、Lucide Icons、SheetJS XLSX），包含 6 大課程分節、互動教材、10 題隨堂測驗、學生學習歷程與教師管理後台
- `netlify/functions/` — 7 支 Netlify Functions v2 (`.mts`)：
  - `public-state.mts` (`GET /api/state`)：讀取學生名單與測驗結果摘要
  - `quiz-submit.mts` (`POST /api/quiz/submit`)：後端評分、寫入 `quiz_results` / `quiz_attempts` 與 `activity_logs`
  - `track.mts` (`POST /api/track`)：記錄進站、切換分頁、閱讀單元、教材互動與停留時間心跳（支援 `sendBeacon`）
  - `admin-auth.mts` (`POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/me`)：教師登入驗證與 HttpOnly HMAC Session Cookie
  - `admin-dashboard.mts` (`GET /api/admin/dashboard`)：後台完整數據（名單、成績、使用統計、操作時間軸）
  - `admin-roster.mts` (`POST /api/admin/roster`)：單筆新增、移除、Excel/CSV 批次匯入名單
  - `admin-manage.mts` (`POST /api/admin/manage`)：修改教師密碼、清空全部/個別學生成績或使用紀錄、刪除單筆操作紀錄
- `server/lib/` — 共用模組（`db.mts`、`auth.mts`、`quiz.mts`）
- `netlify/database/migrations/20261202183000_init_schema.sql` — Postgres 資料表結構（`settings`, `students`, `quiz_results`, `quiz_attempts`, `student_usage`, `activity_logs`）

## 3. 新電腦接管步驟
1. 安裝相依套件：`npm install`（Windows PowerShell 若封鎖 `.ps1` 請用 `npm.cmd` / `npx.cmd`）
2. 登入指定 Netlify 帳號：`npx netlify login`（務必確認瀏覽器以 **`pair.nknu@gmail.com`** 登入並點擊 Authorize）
3. 驗證帳號：`npx netlify status`（確認 Email 為 `pair.nknu@gmail.com`）
4. 連結既有站台：`npx netlify link --id 9b6edcbd-0eff-478a-9844-a639403c7eee`
5. 本機開發測試：`npx netlify dev --offline`（首次需執行 `npx netlify database migrations apply` 套用本機 DB）
6. 正式部署更新：`npx netlify deploy --prod`

## 4. 重要維護注意事項（給接管的 AI 助手）
- **切勿修改或刪除** `netlify/database/migrations/20261202183000_init_schema.sql`，該遷移檔已套用於正式環境；若需修改資料表結構，請新增新的時間戳記 `.sql` 遷移檔（如 `20261204100000_xxx.sql`）。
- **切勿清空或覆蓋正式環境資料庫**：正式環境已有實際班級名單與學習紀錄。
- 確認部署前 `.netlify/` 維持在 `.gitignore` 中，避免提交本機連結檔。
- 教師登入密碼採 scrypt 加鹽雜湊存於資料庫 `settings` 表（`teacher_account`），預設帳號 `pair`，切勿將明文密碼寫進前端程式碼。
- 前端防誤點機制：學生選取或切換身分須經過兩步驟確認，且教師登入後台狀態下不會寫入任何學生追蹤紀錄。
