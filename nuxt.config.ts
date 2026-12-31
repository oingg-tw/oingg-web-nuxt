// https://nuxt.com/docs/api/configuration/nuxt-config
const onCloudflare = process.env.NITRO_PRESET === 'cloudflare_module'
// 輸出安盈選家、安盈收租、安盈轉租、公司官網的靜態檔（scripts/sites/export.mjs）：只打包這四站的頁面。放在自己的資料夾，開著的 dev server 不受影響
const exporting = !!process.env.EXPORT_SITES

export default defineNuxtConfig({
  ...(exporting && {
    buildDir: '.nuxt-sites',
    hooks: {
      'pages:extend': (pages) => { pages.splice(0, pages.length, ...pages.filter(({ path }) => /^\/(home|estate|lease|company)\b/.test(path))) },
      // 最外層與錯誤頁換成 app/own/ 的，我們的外掛只留換網址的那一支：登入、Element Plus 的修正這四站用不到
      'app:resolve': (app) => {
        app.mainComponent = '~/own/app.vue'
        app.errorComponent = '~/own/error.vue'
        app.layouts = Object.fromEntries(['estate', 'company'].map(name => [name, app.layouts[name]!]))
        app.plugins = app.plugins.filter(({ src }) => src.includes('node_modules') || src.includes('sub-sites'))
      }
    }
  }),
  compatibilityDate: '2025-07-15',
  // 部署的建置代號就是提交（2026-12-22）：/_nuxt/builds/latest.json 看得到網站跑的是哪一版，check-plan-parity 的結果檔寫它。本機沒有這個變數，照 Nuxt 隨機產生
  buildId: process.env.WORKERS_CI_COMMIT_SHA,
  // 部落格文章 2026-11-20 起在業務中台（管理站寫、人按發布），經 /api/cached 讀；@nuxt/content、content/blog 與 D1 都拿掉了
  modules: exporting ? [] : ['@element-plus/nuxt', '@nuxtjs/robots', '@nuxtjs/sitemap'],
  // 正式網址（2026-12-29，使用者：「安盈選股stock.oingg.com」；oingg.com 留給公司官網），還沒接上，網站只有 DEV（見 CLAUDE.md 的 Facts the code doesn't show）。@nuxtjs/robots 與
  // @nuxtjs/sitemap 靠它寫絕對網址（sitemap 的 <loc>、robots.txt 的 Sitemap: 那一行）
  site: {
    url: 'https://stock.oingg.com'
  },
  // @nuxtjs/robots ships "disable non-production environments from being indexed" as a
  // built-in default (confirmed in its own README) — this is what actually satisfies "確保站在
  // dev環境是隱身的": running `nuxt dev` renders a blanket Disallow, verified live. No manual
  // env check needed/added here. Verified live 2026-09-20, three independent layers in dev:
  // /robots.txt is `User-agent: * / Disallow: /`, the response carries
  // `x-robots-tag: noindex, nofollow`, and every page's own <meta name="robots"> says the same.
  // The header is the strongest of the three — it covers non-HTML responses too.
  //
  // public/_robots.txt 是這個模組的輸入檔（它會讀進去再產生 robots.txt）。個人頁不列在裡面（2026-12-27）：它們各自宣告 noindex、也在下面的
  // sitemap.exclude 裡，而被 robots.txt 擋住的頁，爬蟲讀不到它的 noindex，網址還是可能出現在搜尋結果
  //（https://developers.google.com/search/docs/crawling-indexing/block-indexing）。Disallow 又是開頭相同就擋：原本的 /calendar 連公開的
  // /calendar/months、/calendar/capital-increases 一起擋了
  robots: {},
  // @nuxtjs/sitemap auto-discovers static routes from app/pages/ (including /blog itself). The
  // blog posts come from 業務中台 through server/api/__sitemap__/blog.get.ts (published only,
  // /blog/{slug}) and land in `pages` with the app sources.
  //
  // Three sitemaps under one index (2026-09-19): `pages` (the static app routes plus the blog
  // posts), `hubs` (below) and `stocks` (the per-stock URLs, fed at request time by the Nitro
  // handler server/api/__sitemap__/stocks.get.ts, chunked: the stock list lives in 業務中台).
  sitemap: {
    // Per-visitor pages (settings, holdings, watchlist, account, calendar, today) carry `robots: noindex`
    // in their own useSeoMeta and must not be advertised here either — a noindex URL inside a sitemap is a contradiction Search Console reports (2026-09-19).
    // /industries/sensitivity：2026-11-04 先隱藏、導到 /industries/cycle（見那一頁），導走的網址不放進網站地圖
    // /industries 與 /industries/overview：2026-11-09 產業索引先隱藏，/industries 畫殖利率分析（標準網址是 /industries/dividend），overview 導回 /industries
    // /industries/** 與 /industry/**：產業索引 2026-12-06 整個先隱藏（使用者：「整個產業索引功能請先註解掉。」），轉到首頁（見 routeRules）
    exclude: ['/appearance', '/holdings', '/holdings/**', '/watchlist', '/watchlist/**', '/profile', '/account', '/account/**', '/newsletter/**', '/calendar', '/today', '/home/**', '/estate', '/estate/**', '/lease', '/lease/**', '/company', '/company/**', '/auth/**', '/share/**', '/industries/sensitivity', '/industries', '/industries/overview', '/industries/**', '/industry/**'],
    sitemaps: {
      pages: {
        includeAppSources: true,
        // 子網站的頁面都列在 hubs：分到子網域時網址不一樣
        exclude: ['/macro', '/macro/**', '/loan', '/loan/**'],
        sources: ['/api/__sitemap__/blog']
      },
      stocks: {
        sources: ['/api/__sitemap__/stocks'],
        chunks: true
      },
      // The hub pages' dynamic routes（/rank/…, /learn/lessons/…, /macro/…, /etf/…, /preferred/…, /reit/…）—
      // server/api/__sitemap__/hubs.get.ts, from the same cached datasets the pages render
      // (2026-09-19, the SEO build). The static hub indexes are auto-discovered under `pages`.
      hubs: {
        sources: ['/api/__sitemap__/hubs']
      }
    }
  },
  // Nuxt's own composables/ auto-import default only scans the top-level directory plus
  // one level of *`/index.ts` files — a nested composables/<domain>/useXxx.ts layout (see
  // that folder's own organization, split by domain since it outgrew a single flat
  // directory) is invisible to it without this. Confirmed live: without this entry, every
  // composable under a subfolder came back "is not defined" at runtime (SSR crash on
  // app.vue) even though vue-tsc's path-alias resolution stayed green the whole time —
  // type-checking and Nuxt's runtime auto-import are two independent mechanisms, only one
  // of which this config actually controls.
  imports: { dirs: ['composables/**'] },
  // Default is 'en' — every other string in this app is 繁體中文, so el-pagination's
  // "20/page", el-date-picker's month names, etc. would be the one inconsistently-English
  // corner left otherwise. zh-tw (not zh-cn) to match htmlAttrs.lang below.
  elementPlus: { defaultLocale: 'zh-tw' },
  // vue-echarts 的樣式（x-vue-echarts 是 display:block）原本由它的 JS 在瀏覽器裡注入：伺服器輸出的圖表容器在那之前是行內元素、高度 0，
  // JS 到了才撐開成 320px，把下面整段往下推——2026-10-18 全站量測（scripts/check-layout-shift.mjs）有圖的頁面在 1440 寬幾乎都是這一段
  //（0.07～0.16）。放進全站 CSS，第一次繪製就是對的高度。
  // 本站的全站樣式分三個檔（2026-10-21）：main.css（版面與共用元件）→ theme.css（顏色）→ element-plus.css（Element Plus 的修正）。
  // 順序有意義：同特異性時後面的贏，Element Plus 的修正要蓋過前兩個
  css: exporting ? ['~/assets/css/theme.css'] : ['vue-echarts/style.css', '~/assets/css/main.css', '~/assets/css/theme.css', '~/assets/css/element-plus.css'],
  // 所有 CSS 的 font-size 在建置時換成 rem（Freego CS2140401C，見那個檔案）；Nuxt 預設的 autoprefixer、cssnano 照樣接在後面
  postcss: { plugins: { './postcss-font-size-rem.mjs': {}, './postcss-site-scope.mjs': {} } },
  // 連結只在滑鼠移上去或鍵盤聚焦時預先載入，不是一出現在畫面上就載（2026-10-16 DEV 的 Lighthouse）：ETF 篩選結果每一列都連到
  // 有圖表的 ETF 個別頁、頁首有外觀設定，可見即預載讓每一頁一進來就抓下並執行 575 KiB 的 ECharts（ETF 篩選頁 479 KiB 沒用到），
  // 跟這一頁真正要的資源搶頻寬與 CPU。滑過去才載，點下去時多半已經載好
  experimental: {
    ...(exporting && { appManifest: false, speculationRules: false }), // 用不到版本清單；後者寫的是 /estate、/company，在各站自己的網址上對不到
    defaults: {
      nuxtLink: { prefetchOn: { visibility: false, interaction: true } }
    }
  },
  // 首次繪製前的請求合併（2026-11-12 PSI 手機：每頁 66–119 個 modulepreload、10–32 個擋渲染的 CSS 檔，模擬慢速 4G 時首次繪製算成實測的 2–3 倍）：
  // - initial：entry 靜態載入的 chunk（42 個，27 個不到 4 KiB）本來就每頁都載，合成一個不會讓任何一頁多載程式碼。$initial 是 Rolldown 內建的標籤
  // - element-plus-style：Element Plus 每個元件一個的樣式（css.*.css，/stock/2330 的 32 個 CSS 檔裡有 17 個）合成一個檔、全站快取；
  //   只含本站用到的元件（約 15 KB brotli，全套是 37 KB）。順序照舊在本站的全站 CSS 之後，element-plus.css 的覆寫本來就照這個順序寫
  // 試過 features.inlineStyles: true：全站 CSS 寫進 HTML（每頁 +12 KB gzip），Element Plus 與 <ClientOnly> 裡元件的 CSS 連結卻都還在（Nuxt 只拿掉
  // 確定整份都內嵌了的檔），所以沒用
  vite: {
    $client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [
                { name: 'element-plus-style', test: /element-plus[\\/](?:es[\\/]components[\\/][^\\/]+[\\/]style[\\/]|theme-chalk[\\/])/, priority: 1 },
                { name: 'initial', tags: ['$initial'] }
              ]
            }
          }
        }
      }
    }
  },
  // asyncContext（2026-10-26）：businessFetch 在快取函式裡也要知道是哪個請求在等，冷啟動的量測才記得到使用者那個請求上
  //（server/utils/business.ts 的 noteBusinessColdStart 用 useEvent()）
  // externals.inline（2026-10-26，冷啟動）：這幾個套件打包進伺服器 chunk，讓 Rollup 剔掉用不到的部分。留在 node_modules 的話，伺服器端
  // 從彙總入口載入，第一次渲染就把整套讀進來（本機量：echarts 494＋zrender 95＋lodash-es 640 個模組；lodash-es 是 Element Plus
  // 帶進來的）。第一次渲染要載入的模組 1,578 → 352，收到請求到發出第一支業務中台呼叫 2.9～3.3 → 0.8～0.9 秒（各 3 次）。
  // 全部打包（noExternals）會讓個股頁渲染失敗（Class extends value [object Module]），所以只列這幾個
  // Cloudflare Workers 版（2026-10-27，建置時 NITRO_PRESET=cloudflare_module，見 docs/cloudflare-migration-plan.md）：靜態檔由 Cloudflare 送、
  // 邊緣自己壓，不先壓；快取放 KV（binding CACHE）——isolate 很短命，記憶體裡的快取幾乎命中不了。專案根目錄的 wrangler.jsonc 由 Nitro
  // 併進 .output/server/wrangler.json。全部打包（Workers 一定要）在 Workers 上沒有出現上面那個個股頁錯誤
  nitro: {
    experimental: { asyncContext: true },
    externals: { inline: ['echarts', 'zrender', 'vue-echarts', 'lodash-es'] },
    // base 是 KV 鍵的前綴：鍵永遠不過期，改了回應形狀而舊值讀不懂時換一個（v2：2026-10-30 Go／TS 退場、拿掉讀舊鍵的並存；
    // v3：2026-11-03 數量改成 JSON 數字，讀取端不再收字串）
    ...(exporting && { output: { dir: '.output-sites' } }),
    ...(onCloudflare && { storage: { cache: { driver: 'cloudflare-kv-binding', binding: 'CACHE', base: 'v3' } }, cloudflare: { deployConfig: true } })
  },
  // 篩選區首頁拿掉（2026-10-16 使用者：「screener 這一個畫面是多的，我希望預設就是跑到 screener/common 就好」）。站內連結都直接指向
  // /screener/common，這條只接住書籤、外部連結與搜尋引擎（301 讓它把 /screener 換成新網址）
  routeRules: {
    // 全站安全標頭（2026-11-09，業務中台轉來的個資保護文件 §1）：別的網站不能把本站嵌進 iframe（點擊劫持）、瀏覽器不猜檔案型別、
    // 不准 <object> 與改 <base>。都不限制 script，Firebase 登入、GA、LINE 登入照舊。referrer 跟 head 的 meta 一樣（不能用 no-referrer：
    // Firebase 的 Browser key 要看 Referer）；/share/** 的 strict-origin 比較具體，蓋過這裡。
    // 沒加：HSTS（DEV 的 .dev 網域瀏覽器本來就只走 HTTPS；正式站的網域定了再決定，瀏覽器會記住、收不回來）、限制 script 的完整 CSP（要先用 Report-Only 觀察）
    '/**': { headers: { 'x-frame-options': 'SAMEORIGIN', 'content-security-policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' } },
    // 公司官網、安盈收租與安盈轉租的首頁和規定只有內文，不載程式（要登入時拿掉）
    '/company/**': { noScripts: true },
    '/estate': { noScripts: true },
    '/estate/rules': { noScripts: true },
    '/lease': { noScripts: true },
    '/lease/rules': { noScripts: true },
    '/screener': { redirect: { to: '/screener/common', statusCode: 301 } },
    // 今日摘要 2026-11-30 從持股管理搬到我的股票（/holdings/today 只在 DEV 上了幾個小時）
    '/holdings/today': { redirect: { to: '/today', statusCode: 301 } },
    // 配息從哪來淘汰（2026-12-06，使用者：「教學功能被learn幾堂課完整取代了」）：同一家公司的第 1 堂真的公司對照頁
    '/learn/dividend-source/**': { redirect: { to: '/learn/lessons/earnings/real/**', statusCode: 301 } },
    // 用分數篩的四個範本 2026-11-10 拿掉（shared/utils/hub-slugs.ts 的 SCREENER_TEMPLATE_SLUGS），條件說明頁接回篩選頁
    '/screener/common/financial-resilience': { redirect: { to: '/screener/common', statusCode: 301 } },
    '/screener/common/earnings-quality': { redirect: { to: '/screener/common', statusCode: 301 } },
    '/screener/common/turnaround': { redirect: { to: '/screener/common', statusCode: 301 } },
    '/screener/common/growth-momentum': { redirect: { to: '/screener/common', statusCode: 301 } },
    // 上一輪景氣循環沒有超額的三個範本 2026-11-24 拿掉（同上）
    '/screener/common/value': { redirect: { to: '/screener/common', statusCode: 301 } },
    '/screener/common/low-volatility': { redirect: { to: '/screener/common', statusCode: 301 } },
    '/screener/common/dividend-stability': { redirect: { to: '/screener/common', statusCode: 301 } },
    // 預設範本 2026-11-26 改名、換代稱（使用者選「換新的」）：舊代稱轉到新那一組（選股策略頁的 #代稱 會自己展開）
    '/screener/common/high-yield-financial-strength': { redirect: { to: '/screener/strategies', statusCode: 301 } },
    // 52 週股價漲幅、跌幅的排行 2026-11-25 拿掉（競品都沒有，shared/utils/hub-slugs.ts 的 RANK_PAGES）
    '/rank/price-return-52w': { redirect: { to: '/rank', statusCode: 301 } },
    '/rank/price-drop-52w': { redirect: { to: '/rank', statusCode: 301 } },
    // 更新紀錄 2026-11-25 拿掉（使用者：「changelog 移除 反正也沒有好好維護更新」）；站內信、全站橫幅照舊讀同一份更新紀錄
    '/changelog': { redirect: { to: '/', statusCode: 301 } },
    // 大師徽章 2026-12-05 淘汰（使用者：「大師徽章這一頁淘汰，用來精簡頁面」）：網站導覽裡它排在「我想學會看這些數字」，所以轉到新手專區
    '/guru-indicators': { redirect: { to: '/learn', statusCode: 301 } },
    // 股票風險溢酬 2026-12-05 拿掉（使用者：「macro/equity-risk-premium 請移除」）：轉到安盈總經首頁
    '/macro/equity-risk-premium': { redirect: { to: '/macro', statusCode: 301 } },
    // 產業索引 2026-12-06 整個先隱藏（使用者：「整個產業索引功能請先註解掉。」）：/industries 底下的分析頁與 /industry/{類股} 的類股頁先轉到首頁，302 因為之後要打開；
    // 程式碼都留著。入口（頁首、網站導覽、首頁便當格、錯誤頁、個股麵包屑的類股那一層、/stock 的舊轉址）各自註解掉，恢復時拿掉這三行、打開那些註解
    '/industries': { redirect: { to: '/', statusCode: 302 } },
    '/industries/**': { redirect: { to: '/', statusCode: 302 } },
    '/industry/**': { redirect: { to: '/', statusCode: 302 } },
    // public/images 原本沒有 Cache-Control（2026-10-16 PSI：首頁主圖 95 KB、logo 7 KB 每次造訪都重新驗證或重新下載；/_nuxt 有一年
    // immutable）。檔名沒有雜湊，所以不用 immutable：換了圖最多一天就換新
    '/images/**': { headers: { 'cache-control': 'public, max-age=86400, stale-while-revalidate=604800' } },
    // 分享連結（2026-10-19）：內容即時、關掉就要立刻失效，CDN 不能快取；不給搜尋引擎收錄；連到外站時不帶網址（token 在路徑裡）。
    // 不寫進 robots.txt：LINE、Facebook 的連結預覽要抓得到標題
    // strict-origin 而不是 no-referrer（2026-10-22）：Firebase 的 Browser key 加了網站限制，沒有 Referer 的登入請求會被擋——在分享頁登入、
    //「加到我的觀察清單」都會失敗，而且單頁應用整段沿用第一頁的政策，從分享連結進站的人之後每一頁都會被擋。strict-origin 只送網域、不送路徑，
    // token 照樣不外洩
    '/share/**': { headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'strict-origin' } },
    // 電子報的退訂頁（2026-11-16）：信件標頭那把 token 在網址的 ?t= 裡，同分享連結：不快取、不收錄、Referer 只送網域
    '/newsletter/**': { headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'strict-origin' } }
  },
  app: {
    head: {
      // Fallback only — pages with their own useSeoMeta({ title }) override this outright.
      // Without it, any page that doesn't set its own title showed a BLANK browser tab, not even
      // the site name — reported directly ("希望瀏覽器上面的tab要呈現網站名稱").
      title: '安盈選股',
      // The brand-suffix `titleTemplate` (「{page title}｜安盈選股」, 2026-09-19) lives in
      // app.vue's own useHead(), NOT here — `app.head` must stay serializable, and the template
      // needs to be a function (a bare '%s｜安盈選股' string would render「｜安盈選股」for pages
      // with no title of their own, instead of this bare brand fallback). Confirmed live: a
      // function here is both a typecheck error and silently ignored at runtime.
      // class/data-theme-color/data-market are NOT set here — useAppTheme.ts's own useHead()
      // call owns those reactively (cookie-backed, so it renders correctly server-side on
      // every request, not just after client hydration). Setting them here too would just
      // create a second, conflicting source for the same attributes.
      htmlAttrs: { lang: 'zh-Hant' },
      // viewport-fit=cover：畫面用到實體邊緣，避開瀏海、手勢條由 CSS 的 env(safe-area-inset-*) 負責（2026-11-07）。
      // 不要加 maximum-scale／user-scalable：WCAG 1.4.4 要能放大到 200% 以上。
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      // referrer：瀏覽器的預設值，寫出來是為了蓋掉 Nitro 錯誤頁（所有 404）固定送的 `referrer-policy: no-referrer`（2026-10-22）。Firebase 的
      // Browser key 只收自己網站送來的請求，沒有 Referer 的會被擋；單頁應用整段沿用第一頁的政策，從壞連結進到 404 頁再點站內連結的人，之後登入
      // 都會失敗。meta 會更新文件的政策，跨站只送網域、不送路徑（分享頁的 token 照樣不外洩）
      meta: [{ name: 'referrer', content: 'strict-origin-when-cross-origin' }],
      // 不載網路字型，用系統內建字（main.css 的 --el-font-family）。2026-10-16 DEV 的 Lighthouse：Noto Sans TC 每頁 17 個檔、1.1 MB，
      // 而且它的樣式表擋渲染；減成 400／700 兩個字重之後下載量一樣。使用者：「如果評測依舊不好，再改就用內建的吧」。
      link: [
        // favicon.ico itself is auto-detected at /favicon.ico by browser convention even
        // without this, but an explicit <link> is still the more robust/modern approach (some
        // browsers/contexts skip the convention, e.g. when the page has a <base> tag or is
        // served from a non-root path). 2026-09-06: regenerated as a real multi-resolution ICO
        // (16/32/48px, embedded PNG frames) — was a single fixed 32x32 frame before, which
        // looks soft/pixelated wherever a browser wants a smaller or larger size. Rebuilt again
        // same day from a user-supplied source matching the new public/images/logo.svg mark.
        // Deliberately NOT adding a web app manifest / 192px+512px PWA icon set alongside
        // these — there's no manifest.json or other PWA infrastructure in this app yet, and
        // shipping icon files for a capability that doesn't exist would be dead weight, not
        // future-proofing (per direct discussion: "我是確定網站用 但我不確定未來有多少使用情境").
        // 沒有 apple-touch-icon：public/ 裡從來沒有那個檔案，原本的 <link> 讓每台 iOS 裝置開站都 404（2026-10-08 拿掉）
        { rel: 'icon', href: '/favicon.ico', sizes: 'any' }
      ]
      // Google Analytics 只有一套：app/plugins/firebase.client.ts 載入的 gtag.js，ID 跟著各環境的
      // NUXT_PUBLIC_FIREBASE_MEASUREMENT_ID 走。2026-09-14 在這裡另外寫死的 gtag（G-6SNYW0NYGL）2026-10-16 拿掉：不分環境，
      // 本機與 DEV 的測試流量全算進去，而且跟 Firebase 那套重複計數、gtag.js 多載兩次（Lighthouse 量到約 490 KiB）
    }
  },
  runtimeConfig: {
    // 業務中台（原 業務中台）的網址，伺服器專用（2026-10-08 起瀏覽器一律走同網域的 /api/core 與 /api/cached，見
    // server/api/core/[...path].ts）。原本是 public.apiBase，會寫進每一頁的 HTML。環境變數 NUXT_BUSINESS_BASE。
    businessBase: 'http://localhost:5400',
    // 業務中台 Cloud Run 的 IAM audience（NUXT_BUSINESS_AUDIENCE，2026-10-14）：部署環境填業務中台的服務網址，Nitro 會帶 ID token；
    // 本機與 CI 留空＝不帶身分。見 server/utils/business.ts 的 businessAuthHeaders
    businessAudience: '',
    // 證明請求來自 Nitro 的共用金鑰（業務中台 7f0d8b6）：業務中台只在金鑰相符時採用 X-Oingg-Client-Ip，未登入的請求才能
    // 依使用者 IP 分別限流，而不是全站共用 Nitro 一個 IP 的額度。環境變數 NUXT_BUSINESS_NITRO_KEY，伺服器專用。
    businessNitroKey: '',
    // web-nuxt 在 Cloudflare Workers 上的 Google 身分（2026-10-27）：服務帳戶金鑰的 JSON 整份（NUXT_GOOGLE_SERVICE_ACCOUNT_KEY，Cloudflare 的機密）。
    // 本機與 CI 留空。見 server/utils/business.ts 的 businessAuthHeaders
    googleServiceAccountKey: '',
    // 數據中台的網址，也是它 IAM 的 audience（NUXT_ANALYSIS_BASE，2026-10-28）：只拿來在打業務中台時順手叫醒它（GET /），見
    // server/utils/business.ts 的 wakeAnalysis。本機與 CI 留空＝不叫
    analysisBase: '',
    // 停站開關（NUXT_MAINTENANCE）：有值就全站回維護頁，見 server/middleware/00.maintenance.ts
    maintenance: '',
    public: {
      // 安盈選股的網址（NUXT_PUBLIC_MAIN_URL，例如 https://stock.oingg.com，結尾不加斜線）：填了，子網站就分到各自的子網域；空的＝就在
      // /macro、/loan 底下。見 shared/utils/sub-sites.ts
      mainUrl: '',
      firebase: {
        apiKey: '',
        authDomain: '',
        projectId: '',
        storageBucket: '',
        messagingSenderId: '',
        appId: '',
        measurementId: ''
      },
      // LINE 登入的 channel ID（公開的 client_id；secret 只在業務中台）。預設是 DEV 的「安盈選股Dev」，PRD 用
      // NUXT_PUBLIC_LINE_LOGIN_CHANNEL_ID 換成自己的 channel（同一個 provider，LINE userId 才一致）
      lineLoginChannelId: '2012073650',
      // 無障礙標章（2026-10-08）：核發後貼官方的連結與圖片網址（NUXT_PUBLIC_A11Y_MARK_URL／NUXT_PUBLIC_A11Y_MARK_IMG），
      // 空值時頁尾不渲染。
      a11yMark: {
        url: '',
        img: ''
      }
    }
  }
})
