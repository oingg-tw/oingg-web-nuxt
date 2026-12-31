# oingg-web-nuxt

蔓馥金融科技的網站，一個 Nuxt 4 專案。開發規則、每項慣例由哪個元件負責，見 [CLAUDE.md](CLAUDE.md)。

| 網站 | 頁面 | 怎麼上線 |
|---|---|---|
| 安盈選股 | `app/pages/` | 推到 `development` 就部署到測試站（Cloudflare Workers） |
| 安盈總經 | `app/pages/macro/` | 同上，跟安盈選股是同一個 Worker |
| 安盈選貸 | `app/pages/loan/` | 同上 |
| 安盈選家 home.oingg.com | `app/pages/home/` | 靜態檔，自己的 Worker（`scripts/sites/`），使用者看過才發布 |
| 安盈收租 rent.oingg.com | `app/pages/rent/` | 同上 |
| 公司官網 | `app/pages/company/` | 同上 |

哪個網址是哪個網站寫在 [shared/utils/sub-sites.ts](shared/utils/sub-sites.ts)。

## 放在哪裡

- `app/components/`：照用途分資料夾，資料夾名就是元件名的開頭。新增前先找現成的：`pnpm components <關鍵字>`
- `app/composables/`、`app/utils/`、`shared/utils/`：邏輯。`shared/` 是瀏覽器和伺服器都會用到的
- `app/utils/estate/map/`：選家、收租的地圖，全專案唯一不用 Vue 寫的畫面
- `server/`：讀業務中台、快取、轉址
- `scripts/check-*.mjs`：檢查，每一支開頭寫著它在驗什麼、怎麼跑
- `scripts/estate/`：選家、收租的資料怎麼做（`make/`）、怎麼驗（`check/`）。做好的在 `shared/data/estate/`；原始檔在 `scripts/estate/data/`，只在這台電腦上，不進版控

## 常用指令

```bash
pnpm install
pnpm dev                              # http://localhost:3000，六個網站都在，選家、收租在 /home、/rent
pnpm selfcheck                        # 不開瀏覽器的檢查，幾秒；推送前和 CI 都會跑
node scripts/check-stock-pages.mjs    # 開瀏覽器的檢查，dev 要開著；BASE=<網址> 換一個站

node scripts/estate/build.mjs         # 選家、收租的地圖資料，資料有變才要跑
node scripts/sites/export.mjs         # 選家、收租、公司官網畫成靜態檔，放進 dist/
node scripts/sites/serve.mjs          # 看 dist/：公司官網 3101、收租 3192、選家 3193
node scripts/estate/check/all.mjs     # 選家、收租的檢查，約十五分鐘
```
