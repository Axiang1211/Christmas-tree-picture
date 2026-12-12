# 星夜聖誕 · Starlit Noël

[開啟星夜聖誕](https://christmas.app.dreamsworld.top/) · 短網址 https://christmas.dreamsworld.top/ 會自動轉到主站。

兩個網域都綁定同一個 Worker。短網址會以 HTTP 308 保留路徑和查詢參數。Google 登入使用主站網址。訪客草稿和登入狀態依網站來源分開保存。

遠看時吊飾完全隱藏。拉近到全樹視角時，樹枝上會亮起柔和的金色光斑，繼續放大才漸漸顯出照片。卡面沿著樹身轉向，在側面變窄，背面不可見。也可直接在吊飾簿開啟作品。

在星空下旋轉粒子聖誕樹，選一根樹枝，掛上自己的照片與祝福。支援滑鼠、觸控、Google 帳號、管理員審核及本機 MP4 匯出。

[部署到 Cloudflare Workers](https://deploy.workers.cloudflare.com/?url=https://github.com/Axiang1211/Christmas-tree-picture)

## 使用

- 選「掛上祝福」並上傳 JPG、PNG、WebP 或 3D Cards 的 `.3dcard`。舊版 `.holocard.json` 也可匯入。透明前景會合成靜態卡面。三種樣式為無特效、微光與淡彩虹反光。
- 選「選擇樹枝」，拖動聖誕樹並點一個金色掛點。也可以直接使用表單預選的位置。每棵樹有 120 個位置。
- 在樹上點吊飾，或從「吊飾簿」查看。訪客可看公共樹；自己的草稿存在該瀏覽器的 IndexedDB，清除網站資料會移除草稿。
- 登入後可把訪客草稿存到帳號。新作品預設私人；申請公開後等待管理員核准。已公開作品修改後會離開公共樹，重新送審。作者可轉回私人或刪除。
- 管理員使用指定 Google 帳號登入，在「吊飾簿 → 檢視 → 審核後台」核准、退回或下架。兩件作品選到同個公開位置時，第一件核准後會占用該位置，另一件需改選樹枝。
- 在自己的吊飾詳情按「製作 MP4」。12 秒直式影片只特寫這枚吊飾，包含祝福及《Jingle Bells》。支援的裝置可直接分享檔案，也可下載。匯出工作在目前分頁執行，完成前請保持分頁開啟。

## GitHub 與 Cloudflare 部署

1. 以有部署權限的帳號在 Cloudflare Workers & Pages 匯入此儲存庫，分支選 `main`，根目錄用專案根目錄。使用 Node.js 24。安裝階段無需第三方執行期套件，建置指令可使用 `npm test`，部署指令使用 `npm run deploy`。
2. 允許部署建立 Worker 和 D1。Wrangler 4 依 `wrangler.jsonc` 綁定 `DB`。資料表在第一次 API 請求時建立。照片限制為每張 1.3 MB，使用 Base64 與祝福共同儲存，無需 R2。請依資料庫容量監控用量，並將預覽與正式資料分開。
3. 網站使用 Google Identity Services。請在網站的 OAuth 用戶端的 **Authorized JavaScript origins** 加入正式網站的完整 origin（含 https，沒有路徑）；自訂網域和 workers.dev 網址要分別加入。若使用獨立用戶端，將 `GOOGLE_CLIENT_ID` 換成新的公開 client ID 再部署。
4. 管理員預設為專案擁有者指定的 Google 帳號；程式只儲存正規化 Email 的 SHA-256 指紋。Worker 核對 Google 簽章及驗證過的 Email 後才賦予角色。若更換管理員，在 Cloudflare 設定 `ADMIN_EMAIL_SHA256` 並讓原有管理員工作階段失效。
5. 部署後以無痕視窗確認可查看已核准卡片，再以管理員身分登入，確認待審照片可核准、已公開卡片可下架。

公開狀態及照片權限由 Worker 逐次檢查。API 和照片回應使用 no-store。請勿替 `/api/*` 加上覆寫快取的 CDN 規則。

## 本機啟動

需要 Node.js 22.13 或更新版本，建議 24。於專案根目錄執行：

```sh
npm start
```

開啟 http://127.0.0.1:8787 。本機伺服器用 SQLite模擬雲端儲存。設定 `GOOGLE_CLIENT_ID` 環境變數並在 Google 允許此本機 origin 後，即可測試登入。預設本機只監聽 loopback。

```sh
npm test
npm run standalone
```

單檔版 `Starlit-Noel.html` 可離線開啟、製作訪客草稿及匯出自己的影片。共用樹、會員及管理後台請使用服務網址。部分瀏覽器會限制本機檔案的 IndexedDB；使用本機伺服器可取得穩定的網站儲存來源。

## 影片與資料

影片主要使用 WebCodecs 輸出 H.264（576 × 1024、24 fps），不支援該編碼器時改走內建的 H.264 Baseline 編碼（288 × 512、12 fps，約 32 MB）。兩種路徑都把 AAC 配樂封裝進 MP4。匯出不會上傳訪客照片，也不需要影片容器或編碼服務。

`public/` 是網站、粒子樹和本機影片編碼器；`src/worker.mjs` 是帳號、D1 資料和圖片 API；`scripts/local.mjs` 與 `test/` 可在沒有 Cloudflare 帳號的情況下驗證存取權限。
