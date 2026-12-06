// Verification for the hub pages of the 2026-09-19 SEO build（/stock 個股總表, /industry/…, and
// later /rank/…, /screener/{slug}, /metrics/…）plus the landing page's new link sections — the
// sibling of check-stock-pages.mjs. Run with `node scripts/check-hub-pages.mjs` against a running
// `pnpm run dev`（HUB_PAGES_URL / HUB_PAGES_WIDTH to override）. Cookie-less contexts on purpose:
// that is what every crawler and first-time visitor gets.
//
// Per route, the server-rendered HTML must have: exactly one <h1>; an h1→h2→h3 outline with no
// skipped level; a <title> ending with the brand and ≤ 32 CJK-equivalent characters; a meta
// description of 60–90 CJK-equivalent characters; a self canonical without a query (or the route's canonicalPath); BreadcrumbList
// JSON-LD; no internal href carrying a `?`（view state never becomes a URL variant — the
// screener deep links are the one deliberate exception and are allow-listed）; none of the
// compliance register's banned words outside <script>（backend-owned phrases are reported, not
// failed）; and the per-route link/table expectations below. After hydration: no page error, no
// console message mentioning Hydration, the SSR text of every [data-ssr-table] identical to the
// live text, and axe（wcag2a/wcag2aa/best-practice）clean. Status expectations（404 for unknown
// codes/slugs, 301 for a stale sector slug）are checked without a browser.
import { BANNED_WORDS_PATTERN } from '../shared/utils/compliance-words.ts'
import { LEARN_LESSONS, learnLessonPaths, learnRealPath } from '../shared/utils/learn-lessons.ts'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

const baseUrl = process.env.HUB_PAGES_URL ?? 'http://localhost:3000'
const width = Number(process.env.HUB_PAGES_WIDTH ?? 1440)
// HUB_PAGES_ONLY=/learn：只跑路徑以它開頭的頁（狀態碼那幾條照跑）
const only = process.env.HUB_PAGES_ONLY ?? ''

// Emptied 2026-09-20: all three entries (股利穩健, 股價偏低, 不代表便宜或該買) were allowances for
// analysis-ts's own copy, and analysis-ts has since rewritten every one of them — they built the
// same banned-word regex into a pre-push scan on their side (20d5ba4b), so backend copy is now
// linted at its source rather than excused at ours. Verified here first, not taken on report: all
// three are gone from GET /metrics and GET /stocks/:symbol/badges, and both check scripts run
// clean with this list empty. Kept as an empty hook rather than deleted, since the next piece of
// compliance-reviewed backend phrasing that trips the regex will need it again.
const BACKEND_OWNED = []
// 普通股篩選的兩個進入點（2026-10-15 起在 /screener/common 底下）；景氣時鐘循環表的「在景氣時鐘上看」（?cycle=N，2026-10-18，canonical 不帶參數；
// 景氣時鐘 2026-10-21 起是 /macro）
// 除權息月覽的熱力格是那個月清單的連結（?month=，2026-10-21，canonical 不帶參數）；手機的月份列多帶 #ex-months-list，換月後停在清單
const QUERY_LINK_ALLOW = [/^\/screener\/common\?(sector|template)=/, /^\/screener\/(common|etf|preferred)\?f=exDividendMonths(\.EOD)?(:|%3A)\d{1,2}$/, /^\/macro\?cycle=\d+/, /^\/calendar\/months\?month=\d{4}-\d{2}(#ex-months-list)?$/]

// Routes: expectations on the SSR HTML beyond the shared checks.
const ROUTES = [
  // 首頁的「依類股瀏覽」膠囊 2026-11-17 拿掉（使用者：已經包含在便當格裡），首頁不再直接連到類股頁；爬蟲經 /industries 每一列與
  // 頁尾沒列入的類股，連到各類股的殖利率頁（check-click-depth）
  { path: '/', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0 },
  // 2026-10-21 起類股首頁是指標速覽（圖卡＋其他類股），個股連結與公司表在 /companies 與 /dividend 兩面
  { path: '/industry/24-semiconductor', stockLinksMin: 0, industryLinksMin: 30, tablesMin: 0 },
  { path: '/industry/24-semiconductor/companies', stockLinksMin: 100, industryLinksMin: 0, tablesMin: 1 },
  // /industry/13-electronics-legacy was listed here as the thin-sector case（noindex, ≥5 stock
  // links）until 2026-09-22, when it became a real 404. Not a regression: twse-ts found its
  // company_profile held both listed（source='COMPANY_PROFILE'）and unlisted-public
  //（'COMPANY_PROFILE_PUBLIC', ~305）companies, and every one of sector 13's 32 was the latter.
  // analysis-ts e3590506 made the directory listed-only（2,653 → 2,349）, so 13 has no members and
  // getSectors drops it. It now belongs in STATUS_CASES below as an expected 404.
  // 8 → 7 on 2026-09-22, when consecutive-dividend-years was pulled（RANK_PAGES has the reason）.
  // Goes back to 8 with that page, ~2027 Q1.
  // 8 → 13 on 2026-10-21: five ETF rankings（RANK_PAGES 的 universe: 'etf'）。
  // 13 → 20 on 2026-11-03: the /rank cards（方案 B）added seven rankings; every card's lists are in the HTML, so all 20 links are there.
  { path: '/rank', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, rankLinksMin: 20 },
  // 個股連結 ≥ 1（2026-11-02，原本 10）：預設是這個月，淡季（11 月只有 3 檔普通股除權息）到不了 10 個；要確認的是伺服器輸出的清單有連到個股頁。
  // 不改看 ?month=07：這一頁的 canonical 刻意不帶參數，帶了就過不了 self canonical
  { path: '/calendar/months', stockLinksMin: 1, industryLinksMin: 0, tablesMin: 1 },
  { path: '/rank/dividend-yield', stockLinksMin: 50, industryLinksMin: 0, tablesMin: 1, disclaimer: true },
  // ETF 排行的列連到 /etf/{code}，連到 /stock/{code} 會被 301 轉走（securityPath）
  { path: '/rank/etf-aum', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1, disclaimer: true, noStockLinks: true },
  // The app page: no visible breadcrumb（所以沒有 BreadcrumbList — the JSON-LD must match what is on the page）。
  // 篩選區首頁 /screener 2026-10-16 拿掉（301 到這一頁）。標題下的「官方篩選條件說明與依類股瀏覽」連結區塊 2026-10-15 依使用者要求拿掉，所以不再要求類股與條件頁連結
  { path: '/screener/common', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noDescriptionWindow: true, noBreadcrumb: true },
  // 選股策略（2026-11-26）：條件說明頁收進這一頁。方案 D（同日）沒有表：條件寫在名稱底下一行，出處點名稱展開
  { path: '/screener/strategies', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, disclaimer: true, noStockLinks: true },
  // 產業索引 2026-11-09 先隱藏（使用者：「把產業殖利率當作產業索引預設畫面，URL不變化」）：/industries 畫的是殖利率分析，要求同下一列
  { path: '/industries', canonicalPath: '/industries/dividend', stockLinksMin: 0, industryLinksMin: 30, tablesMin: 0, noDescriptionWindow: true, noBreadcrumb: true },
  // 殖利率分析（2026-10-01 從 /industries 拆出來）。跟它的兄弟頁同樣沒有麵包屑，tablesMin 0
  // 也是刻意的：它的工作是那張圖，逐類股的數字原本在 /industries，硬塞一張重複的表只是為了過檢查。
  { path: '/industries/dividend', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noDescriptionWindow: true, noBreadcrumb: true },
  { path: '/industries/growth', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noDescriptionWindow: true, noBreadcrumb: true },
  // 營收與景氣（2026-10-10；10-24 從「景氣敏感度」改名）：圖後有一張依類股代號排的表，每列連到類股頁
  { path: '/industries/cycle', stockLinksMin: 0, industryLinksMin: 30, tablesMin: 1, noDescriptionWindow: true, noBreadcrumb: true },
  // 景氣敏感度（2026-10-24，股價對景氣同時指標的斜率）：圖後一張依名次排的表，每列連到類股頁。2026-11-04 先隱藏（導到 /industries/cycle），
  // 恢復時打開這一行
  // { path: '/industries/sensitivity', stockLinksMin: 0, industryLinksMin: 30, tablesMin: 1, noDescriptionWindow: true, noBreadcrumb: true },
  // 總經特區的頁面不連到任何公司或類股，兩個連結下限是刻意的 0。2026-10-11 精簡後只剩四頁（見 macro-pages.ts）。
  { path: '/macro', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  // 自己有 route file 的總經頁逐一列出：它們不在 [slug] 模板上，抽樣模板成員碰不到。
  // 景氣時鐘（2026-10-11）2026-10-21 起就是 /macro（上面那一列），舊網址 301 過去
  { path: '/macro/market-events', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  // [slug] 模板上剩下的一頁（2026-10-11 精簡後）。
  { path: '/macro/bond-yield', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  // 2026-11-24 加回來的參考序列頁（不疊大盤）：每頁至少一張逐期表
  { path: '/macro/policy-rate', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/macro/money-supply', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/macro/exchange-rate', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/macro/inflation', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/macro/gdp-growth', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/macro/unemployment', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  // 新手專區（2026-12-04 改版）：首頁是七堂課，指標的連結搬到指標辭典（原本首頁下半的六組）
  { path: '/learn', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0 },
  { path: '/learn/glossary', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, metricLinksMin: 20 },
  // 七堂課：每一堂的開場、每一步、小結各一頁（假設的店，沒有個股列表；小結連到台積電的指標頁）
  ...LEARN_LESSONS.flatMap(learnLessonPaths).map(path => ({ path, stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true })),
  // 小結之後「換成真的公司」（2026-12-05）：一張對照表，名詞連到台積電的指標頁；不給收錄
  ...LEARN_LESSONS.filter(lesson => lesson.recap?.realRows).map(lesson => ({ path: learnRealPath(lesson.slug), stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1, noStockLinks: true, noindex: true })),
  // 六組的組頁（2026-10-12 結構重做）：先看的幾個＋每個 category 一張全部指標表
  ...['earnings', 'cash-quality', 'safety', 'dividends', 'valuation', 'growth'].map(slug => ({ path: `/learn/${slug}`, stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1, metricLinksMin: 10 })),
  { path: '/learn/dupont', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true },
  { path: '/learn/cash-cycle', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true },
  { path: '/learn/dividend-fill', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true },
  // 配息從哪來（2026-10-12 從 /stock/:code/dividend-source 搬來）：個股的數字頁，放在新手專區
  { path: '/learn/dividend-source/2330', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/learn/three-margins-rising', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true, noindex: true },
  { path: '/learn/piotroski-f-score', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true },
  // roe/gross-margin joined METRIC_PAGE_SLUGS 2026-09-20 (the badge-page family) — no longer
  // noindex, so the shared description-length window (60–90 CJK) now applies for real.
  { path: '/learn/roe', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true },
  { path: '/learn/gross-margin', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true },
  // liveGrahamNumber deliberately NOT in METRIC_PAGE_SLUGS yet — see that array's own comment
  // (hub-slugs.ts): its meta description truncates under the 60-CJK floor once
  // clampDescription(text, 90) runs on its ASCII-heavy raw text. `noindex: true` here both
  // documents that as a known, accepted gap and skips the description-length assertion (same as
  // every other noindex route in this list), rather than silently exempting just this one check.
  { path: '/learn/live-graham-number', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true, noindex: true }
]

const STATUS_CASES = [
  { path: '/industry/24-wrong', status: 301, location: '/industry/24-semiconductor' },
  { path: '/industry/99-x', status: 404 },
  // 不在總經註冊表裡的網址 404（2026-10-11 刪掉的頁 2026-11-24 加回來，用原本的網址）
  { path: '/macro/nope', status: 404 },
  // 股票風險溢酬 2026-12-05 拿掉，舊網址 301 到總經特區首頁
  { path: '/macro/equity-risk-premium', status: 301, location: '/macro' },
  // A registered sector code with zero LISTED members — see the ROUTES comment above.
  { path: '/industry/13-electronics-legacy', status: 404 },
  { path: '/industry/19-conglomerate', status: 404 },
  { path: '/industry/abc', status: 404 },
  { path: '/rank/nope', status: 404 },
  { path: '/screener/common/nope', status: 404 },
  // 條件說明頁 2026-11-26 收進選股策略頁：舊網址 301 到那一組的段落
  { path: '/screener/common/low-pb-financial-strength', status: 301, location: '/screener/strategies#low-pb-financial-strength' },
  // 預設範本 2026-11-26 換了代稱：舊的轉到新的那一組
  { path: '/screener/common/high-yield-financial-strength', status: 301, location: '/screener/strategies#high-yield-financial-strength-low-pb' },
  // 用分數篩的四個範本 2026-11-10 拿掉，說明頁接回篩選頁
  ...['financial-resilience', 'earnings-quality', 'turnaround', 'growth-momentum'].map(slug => ({ path: `/screener/common/${slug}`, status: 301, location: '/screener/common' })),
  { path: '/screener/nope', status: 404 },
  { path: '/learn/nope', status: 404 },
  // camelCase input must not become a second URL for the same page.
  { path: '/learn/piotroskiFScore', status: 404 },
  // 2026-10-12 搬到 /learn，沒有對外發布所以不轉址
  { path: '/metrics', status: 404 },
  // The badge-page catch-all (app/pages/stock/[code]/[slug].vue, 2026-09-20) must throw a real
  // 404 on an unrecognized slug, not render an empty page — this is what stops it from silently
  // swallowing a typo'd URL the same way the named sub-routes' own 404s work.
  { path: '/stock/2330/nope', status: 404 }
]

const DISCLAIMER = '本頁面提供之客觀排行與指標統計僅供研究參考，非屬投顧法之推薦買賣建議，使用者應獨立審慎評估風險。'

function stripComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '')
}

function cjkLength(text) {
  let length = 0
  for (const char of text) length += /[　-鿿＀-￯]/.test(char) ? 1 : 0.5
  return length
}

function outlineIsValid(order) {
  let previous = 0
  for (const level of order) {
    if (level > previous + 1) return false
    previous = level
  }
  return true
}

// The site footer's legal disclaimer says「不構成…目標價」— a negation of a banned word, on every
// page; the scan covers the page's own content, so the <footer> is dropped first.
function visibleText(html) {
  return stripComments(html)
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
}

// innerText (the live side of the 'tables stable' comparison) gives DECODED text, so the SSR side
// has to decode too or any table holding a character Vue's SSR escapes fails the comparison for a
// reason that has nothing to do with hydration. Found 2026-09-20: analysis-ts merged its O'Neil
// badges into one `oneilCanslimScore`, whose 顯示名稱 carries an apostrophe — SSR renders it
// `O&#39;Neil`, innerText reads `O'Neil`, and /metrics went red with a 7/7 count match. &amp; is
// decoded last so an escaped entity (`&amp;#39;`) doesn't get double-decoded into a real one.
function decodeEntities(text) {
  return text
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

function tableTexts(html) {
  return [...stripComments(html).matchAll(/<table[^>]*data-ssr-table[^>]*>([\s\S]*?)<\/table>/g)].map(match => decodeEntities(match[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim())
}

const failures = []
function expect(route, name, ok, detail = '') {
  if (!ok) failures.push(`${route} ${name}${detail ? ` (${detail})` : ''}`)
}

// 記下 業務中台 對 POST /screener 回了什麼，放進下面兩個子測試的失敗訊息裡。
//
// 2026-10-02 查「連兩輪逾時 120 秒」時用真瀏覽器抓到的是 `POST localhost:4000/screener → 502`，
// 而腳本原本只印 `rows: 0`：那個訊息分不出「上游拒答」跟「我們的頁面壞了」，所以我整天在找時序
// 規律、方向從頭就錯了。screener 的查詢是瀏覽器直打 業務中台（不經我們的 Nitro 快取），所以頁面能
// 做的事到不了那裡。
//
// 這不是再加一條規律——那個 502 重現不了（同一個 request body 直打 70 次全 200、8 並發也全 200，
// 3～9 秒）。這是讓下一次失敗自己說出原因。
function watchScreenerCalls(page) {
  const seen = []
  page.on('response', response => {
    if (response.request().method() === 'POST' && response.url().includes('/screener')) seen.push(response.status())
  })
  return seen
}

const screenerCallText = seen => `業務中台 回 ${seen.length ? seen.join('/') : '（沒被呼叫）'}`

for (const { path, status, location } of STATUS_CASES) {
  const response = await fetch(`${baseUrl}${path}`, { redirect: 'manual' })
  expect(path, `status ${status}`, response.status === status, `got ${response.status}`)
  if (location) expect(path, 'redirect target', (response.headers.get('location') ?? '').endsWith(location), response.headers.get('location') ?? '')
}

const browser = await chromium.launch()
// ⚠️ **這兩個 screener 子測試會偶發失敗，而且 2026-10-01 一整天沒有找出可預測的規律。**
// 它們自己會重試一次（見下面那一段），但重試沒有讓偶發失敗歸零。
//
// 當天試過四種假設，每一個都先成立再被推翻——**包括兩個我已經寫進這個檔案又拿掉的**：
//
//     移到 ROUTES 迴圈之前    有幫助，但不是每次
//     重啟開發伺服器          沒幫助
//     暖機後等 45 秒          先 PASS，下一輪 FAIL
//     完全不暖機              連過 3 次，之後仍然失敗 1 次
//     加上重試之後再暖機       先 FAIL，緊接著同一台伺服器又 PASS
//
// 最後那一行是關鍵：**同樣的條件連續兩次得到相反結果**，所以它不是任何一個條件造成的。
// 它依賴的是「開發伺服器編譯完 screener 的 client bundle」加上「業務中台 當下不忙」，兩件都不是這支
// 腳本控制得了的。**所以不要再找規律，也不要照某個協定安排呼叫順序**——那是我那天花掉最多輪
// 而且產出兩條錯規則的地方。
//
// **FAIL 的時候這樣確認**：單獨開那一頁，用這支腳本自己的選擇器
// （`.el-table__body .el-table__row`）數列數。穩定是 20 列、第一列約 6.0 秒。確認完不要改頁面。
//
// **兩個 screener 子測試故意跑在 ROUTES 迴圈之前**（2026-10-01）。它們會在瀏覽器裡觸發一次真的
// screener 查詢（實測直打 業務中台 要 2.6~5.3 秒），而開發伺服器在跑完上面那 22 條 hub 路由之後會慢到
// 讓第一列 60 秒都出不來——2026-09-28 的註解就記過同一個現象，當時的結論是「單獨跑這一支再確認」。
//
// 今天第三次踩到之後改成從源頭避開：重啟開發伺服器沒用，因為拖慢它的 22 條路由就在這支腳本自己
// 裡面。把這兩個區塊移到最前面，它們拿到的是最乾淨的伺服器狀態。實測單獨跑時用這支腳本自己的
// 選擇器（.el-table__body .el-table__row）數得到 20 列，所以失敗從來不是頁面的問題。
//
// 這不是把斷言放寬——逾時仍然是 FAIL、仍然印出等了多久。改的只是執行順序。
// Deep link from a condition page: a guest landing on /screener/common?template=low-pb-financial-strength gets that
// template's tab（no onboarding dialog）, real result rows, the unsaved screen's 存成我的篩選, and a URL that then
// carries the screen itself (?f=…) instead of ?template.
{
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(String(error).slice(0, 160)))
  const screenerCalls = watchScreenerCalls(page)
  await page.goto(`${baseUrl}/screener/common?template=low-pb-financial-strength`, { waitUntil: 'load', timeout: 180000 })
  // 訪客那一組是「未儲存」的（2026-10-15 起取代訪客橫幅）：選單旁出現「存成我的篩選」
  await page.getByRole('button', { name: '存成我的篩選' }).waitFor({ state: 'visible', timeout: 60000 }).catch(() => {})
  // Was a flat 8s until 2026-09-22, when this check started failing intermittently on「result
  // rows (0)」while the page itself was fine — verified by loading it twice by hand and getting 20
  // rows both times. The screener runs a LIVE query against 業務中台 on mount, and 業務中台 spent that
  // day recomputing（DuPont four-decimal rerun, three market-wide backfills）, so 8s stopped being
  // enough. Waiting for the rows to exist rather than for a fixed duration removes the guess: it
  // returns as soon as they render and only spends the full budget when something is genuinely
  // wrong.
  // 逾時不要吞掉（2026-09-28）。原本是 `.catch(() => {})`，於是「第一列 60 秒沒出現」跟「頁面真的是空的」
  // 印出來一模一樣，都是 result rows (0)。實際踩到：這一支單獨跑 PASS、接在兩輪 check-stock-pages 後面跑
  // FAIL，而同一時間用瀏覽器手動開是穩定 20 列（第一列約 5.7 秒出現，之後 8 秒內不變）。差別是開發伺服器
  // 跑過 22 條 hub 路由之後變慢，不是頁面壞掉。記下等了多久，讓下一個人一眼看得出是哪一種。
  // 逾時重載一次再等（2026-10-01）。這不是把斷言放寬：真的壞掉的頁面兩次都會失敗，而**一次**
  // 逾時已經被證明不代表頁面壞掉——同一天用這支腳本自己的選擇器單獨量，穩定 20 列、第一列 6.0 秒。
  //
  // 為什麼是重試而不是放寬：這個子測試依賴「業務中台 當下回得出來」，而那不是這支腳本控制得了的。
  //
  // **條件 2026-10-02 查出來了，而且很具體：先跑過 check-stock-pages 就會失敗。**
  // 計次：單獨跑 2 次全 PASS；跑在 check-stock-pages（69 條路由）之後 4 次全 FAIL，而且四次都是
  // `業務中台 回 502`。中間隔多久、是不是串在同一條指令裡都沒有影響——隔了好幾分鐘再單獨跑 hub
  // 仍然失敗，所以關鍵是 業務中台 被那 69 條路由打完之後的狀態，不是這支腳本自己的時序。
  //
  // 所以操作上**兩支檢查要分開跑、而且 hub 先跑**。先前那條「移到最前面沒用、不要找規律」的結論
  // 是我在失敗訊息只有 `rows: 0` 的時候下的——看不見上游狀態，就只能猜時序，方向從頭就錯了
  // （見上面 watchScreenerCalls 的註解）。
  //
  // 逾時的數字是確定的：業務中台 的 `ANALYSIS_SERVICE_TIMEOUT_MS = 10_000`（他們 2026-10-02 回報）。
  // 而且因為我們的 columns 含 `stock.price`，一個請求會觸發**兩次循序的上游呼叫、各自 10 秒上限**
  // （screener 查詢，再加一次 getLatestClosePrices 把股價併進每一列），所以最壞接近 20 秒才失敗，
  // 而 502 不會告訴你是哪一次越界的。
  //
  // **我原本寫「這條查詢特別慢（6～9 秒）所以貼著上限」是錯的，那是負載造成的假象。**
  // 我分別量了慢查詢與對照組——量前者時系統載著、量後者時閒著——於是得到 12～18 倍的落差。
  // 業務中台 指出我的對照組同時換了篩選欄位與有無 stock.price，兩個變數沒隔離。改成四種組合在
  // 同一輪內交錯打、比較配對差值（14 輪、56 次呼叫、零 502）：
  //
  //   grahamNumber 相對 peRatio   配對中位 +262ms（含 price）／+241ms（無 price）
  //   stock.price 的代價           配對中位 +237ms（graham）／+244ms（peRatio）
  //   A/D 中位數比值               1.30，不是 12～18
  //
  // 基線是**每一種組合都約 1.9～2.4 秒**。所以沒有哪一條查詢特別貼著上限；真正的機制是這台機器上
  // 三個服務共用同一個本機上游，負載可以把約 2 秒乘上四、五倍越過 10 秒——業務中台 在重載時量到
  // 連那條「0.5 秒」的對照組都要 8.18 秒。
  //
  // 於是這個子測試的失敗條件也有了正確的解釋：**拖垮它的負載是我們自己的 check-stock-pages**
  // （69 條路由打同一個本機上游），不是 業務中台 的隨機故障，也不在部署環境會發生。
  // 已排除：request body、headers、viewport、瀏覽器 vs curl、單純的持續併發。
  // 2026-10-08：結果區塊寬 < 720px 時 SharedMetricTable 是卡片、el-table 的列在 DOM 裡但 0×0（container query），所以等「可見的
  // 表格列或卡片（.smt-card，不是卡片區本身：空狀態的 <p> 也是它的可見子元素）」其中一種；重試時要回到帶 ?template= 的網址——頁面消費掉 query 之後 reload 會落在沒選策略的空狀態。
  const waitForFirstRow = () => page.locator('.el-table__body tbody tr:visible, .smt-card:visible').first()
    .waitFor({ state: 'visible', timeout: 60000 }).then(() => true).catch(() => false)
  const rowWaitStart = Date.now()
  let rowWaitTimedOut = false
  let rowWaitRetried = false
  if (!await waitForFirstRow()) {
    rowWaitRetried = true
    await page.goto(`${baseUrl}/screener/common?template=low-pb-financial-strength`, { waitUntil: 'load', timeout: 180000 })
    rowWaitTimedOut = !await waitForFirstRow()
  }
  const rowWaitMs = Date.now() - rowWaitStart
  await page.waitForTimeout(2000)
  const state = await page.evaluate(() => ({
    unsaved: [...document.querySelectorAll('.screener-preset-select button')].some(button => button.textContent.trim() === '存成我的篩選'),
    dialogOpen: !!document.querySelector('.el-dialog[aria-modal="true"]'),
    rows: document.querySelectorAll('.el-table__body .el-table__row').length,
    search: location.search
  }))
  expect('/screener/common?template=low-pb-financial-strength', 'guest tab from template', state.unsaved && !state.dialogOpen, `${JSON.stringify(state)} ${screenerCallText(screenerCalls)}`)
  expect('/screener/common?template=low-pb-financial-strength', 'result rows', state.rows > 0, rowWaitTimedOut ? `${state.rows}；重載一次後等第一列共 ${rowWaitMs}ms 仍逾時，${screenerCallText(screenerCalls)}` : `${state.rows}（第一列 ${rowWaitMs}ms${rowWaitRetried ? '，重載過一次' : ''}）`)
  // 2026-10-22 起網址帶著篩選本身（?f=…&c=…，書籤與分享用）：?template 用過就換成那組範本的條件
  expect('/screener/common?template=low-pb-financial-strength', 'template param replaced by the screen (?f=)', !state.search.includes('template=') && state.search.includes('f='), state.search)
  expect('/screener/common?template=low-pb-financial-strength', 'no page errors', pageErrors.length === 0, pageErrors.join(' | '))
  console.log(`/screener/common?template=low-pb-financial-strength: ${failures.some(failure => failure.startsWith('/screener/common?template=low-pb-financial-strength ')) ? 'FAIL' : 'ok'}`)
  await context.close()
}
// Guest strategy picker (2026-09-19, replacing the old onboarding dialog — interface-complexity
// review): no dialog opens on load, the picker's own tiles are in the page, and picking one +
// confirming produces the same unsaved screen + result rows the deep-link case above gets.
{
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(String(error).slice(0, 160)))
  const pickerCalls = watchScreenerCalls(page)
  // 格子在伺服器的 HTML 裡就有（2026-11-13，ScreenerPageShell 的 guestReady）：hydration 之前點了沒反應
  const hydrated = () => page.waitForFunction(() => document.getElementById('__nuxt')?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false, null, { timeout: 60000 })
  // 手機 PageSpeed 的 LCP 就是這片格子：要在伺服器的 HTML 裡，不等 hydration 與 Firebase
  const serverHtml = await (await fetch(`${baseUrl}/screener/common`)).text()
  expect('/screener/common (guest picker)', 'tiles in the server HTML', serverHtml.includes('guest-picker__tile'))
  await page.goto(`${baseUrl}/screener/common`, { waitUntil: 'load', timeout: 180000 })
  await page.locator('.guest-picker__tile').first().waitFor({ state: 'visible', timeout: 60000 })
  await hydrated()
  const noDialogOnLoad = await page.evaluate(() => document.querySelector('.el-dialog[aria-modal="true"]') === null)
  expect('/screener/common (guest picker)', 'no dialog on load', noDialogOnLoad)
  const tileCount = await page.locator('.guest-picker__tile').count()
  // 價值型、低波動、股利連續性 2026-11-24 拿掉，剩成長突破、低淨值比＋財務體質（現金股利類的預設與營收類第二批之後再加）
  expect('/screener/common (guest picker)', 'tiles ≥ 2', tileCount >= 2, `${tileCount}`)
  // 格子只有名稱（2026-11-27，使用者：「把選擇範本與範本詳細說明拆開」）：說明在選股策略頁，格子下面一行連過去。名稱裡沒有句讀，
  // 有的話就是說明又被寫進格子了
  const tileTexts = await page.locator('.guest-picker__tile').allTextContents()
  expect('/screener/common (guest picker)', 'tiles carry the name only', tileTexts.every(text => !/[，。；—]/.test(text)), tileTexts.find(text => /[，。；—]/.test(text))?.trim().slice(0, 40))
  expect('/screener/common (guest picker)', 'one link to the strategies page', await page.locator('.guest-picker a[href="/screener/strategies"]').count() === 1)
  // 點低淨值比＋財務體質那一塊（目前約 70 檔）：成長突破條件嚴格，有些月份一檔都沒有，結果會是空的
  // 名稱開頭要整個對：2026-11-26 範本換成 12 組，名稱裡有「低淨值比」的有三組
  const pickerTile = page.locator('.guest-picker__tile', { hasText: /^\s*低淨值比＋財務體質/ })
  await pickerTile.click()
  await page.locator('.guest-picker__confirm').click()
  await page.getByRole('button', { name: '存成我的篩選' }).waitFor({ state: 'visible', timeout: 60000 })
  // 2026-10-01：原本是固定等 8 秒再數列數——而那正是上面那個子測試 2026-09-22 就放棄的做法，
  // 當時的結論是「等到列出現，而不是等一個猜的秒數」。這一個一直沒跟著改，所以它每次失敗印出的
  // 是光禿禿的 `result rows after confirm (0)`，看不出是沒等夠還是真的空。
  // 現在跟上面同一套：等到第一列出現，逾時就重載一次再等，而且把等了多久印出來。
  const pickerWait = () => page.locator('.el-table__body .el-table__row:visible, .smt-card:visible').first()
    .waitFor({ state: 'visible', timeout: 60000 }).then(() => true).catch(() => false)
  const pickerStart = Date.now()
  let pickerRetried = false
  let pickerTimedOut = false
  if (!await pickerWait()) {
    pickerRetried = true
    // 重載會回到還沒選策略的狀態，所以要重走一次「選那一塊 → 確認」。
    await page.reload({ waitUntil: 'load', timeout: 180000 })
    await pickerTile.waitFor({ state: 'visible', timeout: 60000 }).catch(() => {})
    await hydrated().catch(() => {})
    await pickerTile.click().catch(() => {})
    await page.locator('.guest-picker__confirm').click().catch(() => {})
    pickerTimedOut = !await pickerWait()
  }
  const pickerMs = Date.now() - pickerStart
  const rows = await page.locator('.el-table__body .el-table__row').count()
  expect('/screener/common (guest picker)', 'result rows after confirm', rows > 0, pickerTimedOut ? `${rows}；重載一次後共等 ${pickerMs}ms 仍沒有列，${screenerCallText(pickerCalls)}` : `${rows}（第一列 ${pickerMs}ms${pickerRetried ? '，重載過一次' : ''}）`)
  expect('/screener/common (guest picker)', 'no page errors', pageErrors.length === 0, pageErrors.join(' | '))
  console.log(`/screener/common (guest picker): ${failures.some(failure => failure.startsWith('/screener/common (guest picker) ')) ? 'FAIL' : 'ok'}`)
  await context.close()
}

for (const route of ROUTES.filter(entry => entry.path.startsWith(only))) {
  const url = `${baseUrl}${route.path}`
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  const pageErrors = []
  const hydrationMessages = []
  page.on('pageerror', error => pageErrors.push(String(error).slice(0, 160)))
  page.on('console', message => {
    if (/hydration/i.test(message.text())) hydrationMessages.push(message.text().slice(0, 160))
  })

  const ssrHtml = await (await page.request.get(url)).text()
  const ssr = stripComments(ssrHtml)
  const title = ssr.match(/<title>([^<]+)<\/title>/)?.[1] ?? ''
  const description = ssr.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ''
  const canonical = ssr.match(/rel="canonical" href="([^"]*)"/)?.[1] ?? ''
  const robots = ssr.match(/name="robots" content="([^"]*)"/)?.[1] ?? ''
  const internalHrefs = [...ssr.matchAll(/href="(\/[^"]*)"/g)].map(match => match[1]).filter(href => !href.startsWith('/_nuxt') && !href.startsWith('/api/'))
  const text = visibleText(ssrHtml)
  const banned = [...new Set([...text.matchAll(BANNED_WORDS_PATTERN)].map(match => match[0]))]
  const backendOwned = BACKEND_OWNED.filter(phrase => text.includes(phrase))

  expect(route.path, 'one h1', (ssr.match(/<h1[\s>]/g) ?? []).length === 1)
  expect(route.path, 'outline', outlineIsValid([...ssr.matchAll(/<h([1-3])[\s>]/g)].map(match => Number(match[1]))))
  expect(route.path, 'title brand', title.endsWith('｜安盈選股') || route.path === '/', title)
  expect(route.path, 'title length ≤ 32', route.path === '/' || cjkLength(title) <= 32, `${cjkLength(title)}`)
  // Length window only for indexable pages（a noindex page still gets a description, just not a
  // search-snippet-tuned one）; the landing page keeps its own hand-written copy.
  expect(route.path, 'description 60–90', route.path === '/' || route.noindex || route.noDescriptionWindow || (cjkLength(description) >= 60 && cjkLength(description) <= 90), `${cjkLength(description)}`)
  // canonicalPath：同一份內容掛在兩個網址時，指向標準的那一個（/industries 畫殖利率分析）
  expect(route.path, 'self canonical', canonical === `${baseUrl}${route.canonicalPath ?? route.path}` && !canonical.includes('?'), canonical)
  expect(route.path, 'BreadcrumbList', route.path === '/' || route.noBreadcrumb || ssr.includes('"BreadcrumbList"'))
  if (route.metricLinksMin) expect(route.path, `metric links ≥ ${route.metricLinksMin}`, new Set(internalHrefs.filter(href => /^\/learn\/[a-z0-9-]+$/.test(href))).size >= route.metricLinksMin)
  expect(route.path, 'no query links', internalHrefs.every(href => !href.includes('?') || QUERY_LINK_ALLOW.some(pattern => pattern.test(href))), internalHrefs.filter(href => href.includes('?')).slice(0, 3).join(' '))
  expect(route.path, 'no banned words', banned.every(word => backendOwned.some(phrase => phrase.includes(word))), banned.join(','))
  if (backendOwned.length) console.log(`${route.path}: backend-owned phrases present (warning): ${backendOwned.join(', ')}`)
  expect(route.path, `stock links ≥ ${route.stockLinksMin}`, new Set(internalHrefs.filter(href => /^\/stock\/\d{4}$/.test(href))).size >= route.stockLinksMin)
  expect(route.path, `industry links ≥ ${route.industryLinksMin}`, new Set(internalHrefs.filter(href => href.startsWith('/industry/'))).size >= route.industryLinksMin)
  expect(route.path, `tables ≥ ${route.tablesMin}`, (ssr.match(/<table[^>]*data-ssr-table/g) ?? []).length >= route.tablesMin)
  expect(route.path, 'no Product/AggregateRating', !ssr.includes('"Product"') && !ssr.includes('"AggregateRating"'))
  if (route.rankLinksMin) expect(route.path, `rank links ≥ ${route.rankLinksMin}`, new Set(internalHrefs.filter(href => /^\/rank\/[a-z0-9-]+$/.test(href))).size >= route.rankLinksMin)
  if (route.templateLinksMin) expect(route.path, `template links ≥ ${route.templateLinksMin}`, new Set(internalHrefs.filter(href => /^\/screener\/common\/[a-z-]+$/.test(href))).size >= route.templateLinksMin)
  // The compliance line sits in the page body（above the ranking table / at the end of a
  // condition page）, not only in the footer.
  if (route.disclaimer) expect(route.path, 'disclaimer in body', text.includes(DISCLAIMER))
  // A condition page shows a count, never the matching companies.
  if (route.noStockLinks) expect(route.path, 'no stock list', internalHrefs.every(href => !/^\/stock\/\d{4}$/.test(href)))
  expect(route.path, 'scroll regions labelled', [...ssr.matchAll(/class="shared-table-scroll[^>]*>/g)].every(match => match[0].includes('tabindex="0"') && match[0].includes('aria-label=')))
  if (route.noindex) expect(route.path, 'noindex, follow', robots.includes('noindex') && robots.includes('follow'), robots)

  await page.goto(url, { waitUntil: 'load', timeout: 180000 })
  await page.waitForTimeout(6000)
  // textContent 不用 innerText（2026-10-10）：收在預設關閉的 <details> 裡的表格，Chromium 的 innerText 回空字串，
  // 看起來像整張表在 hydration 後消失；textContent 不管有沒有顯示都給文字。它在儲存格之間不留空白，所以兩邊都去掉空白再比。
  const liveTables = await page.locator('table[data-ssr-table]').evaluateAll(tables => tables.map(table => (table.textContent ?? '').replace(/\s+/g, '')))
  const ssrTables = tableTexts(ssrHtml).map(table => table.replace(/\s+/g, ''))
  expect(route.path, 'tables stable', ssrTables.length === liveTables.length && ssrTables.every((table, index) => table === liveTables[index]), `${ssrTables.length}/${liveTables.length}`)
  expect(route.path, 'no page errors', pageErrors.length === 0, pageErrors.join(' | '))
  expect(route.path, 'no hydration messages', hydrationMessages.length === 0, hydrationMessages.join(' | '))

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'best-practice']).analyze()
  const violations = axe.violations
    .filter(violation => !(route.axeIgnore ?? []).includes(violation.id))
    .map(violation => ({ id: violation.id, nodes: violation.nodes.filter(node => !node.target.some(target => String(target).includes('nuxt-devtools'))) }))
    .filter(violation => violation.nodes.length)
    .map(violation => `${violation.id}×${violation.nodes.length}`)
  expect(route.path, 'axe', violations.length === 0, violations.join(' '))

  console.log(`${route.path}: ${failures.some(failure => failure.startsWith(`${route.path} `)) ? 'FAIL' : 'ok'}`)
  await context.close()
}
await browser.close()

// A RANKING MUST ACTUALLY RANK. Added 2026-09-22, when /rank/consecutive-dividend-years turned out
// to be 台積電 followed by the 49 lowest stock codes among 889 companies all tied at 5 — a page that
// passed every check above while publishing an arbitrary subset of the market as an order.
//
// Two ways a field earns a tie like that, and this catches both. Some are censored by data depth
//（consecutiveDividendYears/consecutiveProfitYears bottom out on mops's 109Q3 XBRL floor and will
// free up once FY115 closes）; others are small integers by definition and never will
//（threeMarginsRising is 0–3, piotroskiFScore 0–9, dividendDistributionCount 1–4 — analysis-ts's
// own market-wide scan, 2026-09-22）. The assertion doesn't care which: if the 50 rows on the page
// span fewer than three distinct values, the ranking isn't ordering anything.
//
// This is the executable form of the restore condition written into RANK_PAGES. Re-adding a pulled
// ranking on the date alone would sail past review; re-adding it while it still ties fails here.
const rankSlugs = [...(await (await fetch(`${baseUrl}/rank`)).text()).matchAll(/href="\/rank\/([a-z0-9-]+)"/g)].map(match => match[1])
expect('/rank', 'rank slugs discovered', rankSlugs.length > 0, `${rankSlugs.length}`)
for (const slug of new Set(rankSlugs)) {
  const { rows = [], groups, direction, valueYear } = await (await fetch(`${baseUrl}/api/hub/rank/${slug}`)).json()
  const distinct = new Set(rows.map(row => row.value).filter(value => value !== null)).size
  expect(`/rank/${slug}`, 'top 50 spans ≥ 3 distinct values', distinct >= 3, `${distinct} distinct in ${rows.length} rows`)
  // ETF 排行的基金類型篩選（2026-10-21）：每一類是自己的前 50 檔——名次從 1 連號、依排行方向排好；第一名不能比全部的第一名更前面
  if (!slug.startsWith('etf-')) continue
  expect(`/rank/${slug}`, 'asset-class groups ≥ 2', (groups?.length ?? 0) >= 2, `${groups?.length ?? 0}`)
  // 總費用率是全年數字，表頭要標年度（RANK_PAGES 的 fullYear）：最近一個完整年度，不會比兩年前還舊
  if (slug === 'etf-expense-ratio-low') expect(`/rank/${slug}`, 'valueYear is a recent full year', valueYear >= new Date().getFullYear() - 2 && valueYear < new Date().getFullYear(), `${valueYear}`)
  for (const group of groups ?? []) {
    const values = group.rows.map(row => row.value)
    const ordered = values.every((value, index) => index === 0 || (direction === 'asc' ? value >= values[index - 1] : value <= values[index - 1]))
    const leadOk = direction === 'asc' ? values[0] >= rows[0].value : values[0] <= rows[0].value
    expect(`/rank/${slug}`, `group ${group.name} ranks 1…n, ordered, ≤ 50`, group.rows.every((row, index) => row.rank === index + 1) && ordered && leadOk && group.rows.length <= 50, `${group.rows.length} rows`)
  }
}

// 類股家數的三方對帳（2026-10-01）。畫面上同一個類股的家數出現在三個地方，而它們來自三個不同的
// 母體，今天剛好一致——而「今天剛好一致」正是最該自動盯著的那種狀態：
//
//   膠囊（首頁／screener）  getSectors()，自己數 directory 且排除興櫃
//   產業頁標頭              數那一頁真的列出幾家（screener 列數 ＋ 沒有 screener 列的成員）
//   /industries 的表格      上游 sector-dividend-summary 自己的 companyCount
//
// 為什麼需要這一條：2026-10-01 之前膠囊借的是型錄的 companyCount，而型錄含興櫃、產業頁從
// 2026-09-26 起不顯示興櫃——34 個類股裡 26 個的膠囊數字跟頁面列數不符，最大差 93（生技醫療業
// 膠囊 252、頁面 159）。那種落差不產生 404，所以 check-click-depth 抓不到，撐了五天沒人發現。
//
// 第三份（上游的）刻意留在斷言裡而不是只比自己那兩份：業務中台 2026-10-01 實測它等於「排除興櫃、
// 排除 DR」，正好是我們要的那個母體——但那是上游的選擇不是契約。對帳的價值就在它哪天不再相等。
// 容許 ±4：實測「其他業」的 screener 有 4 檔 directory 沒歸在那一類，那是母體交集的真實差異，
// 不是我們算錯（要消掉它得對 34 個類股各跑一次 screener，冷快取時首頁會等兩分鐘）。
const hubSectors = await (await fetch(`${baseUrl}/api/hub/sectors`)).json()
const dividendSummary = await (await fetch(`${baseUrl}/api/hub/sector-dividend-summary`)).json()
const summaryCounts = new Map((dividendSummary.sectors ?? []).map(sector => [sector.sectorCode, sector.companyCount]))
expect('/api/hub/sectors', 'sectors discovered', hubSectors.length > 0, `${hubSectors.length}`)
// 持股股利 5 年成長率是 /industries/dividend 的橫軸（2026-11-04 有 32 個類股超過 5 家）：上游沒數字時頁面照樣 200，只是圖和手機的表都不見
const holderSectors = (dividendSummary.sectors ?? []).filter(sector => sector.holdingDividendGrowthRate5y?.count >= 5).length
expect('/industries/dividend', 'holder growth axis has values', holderSectors >= 25, `${holderSectors} sectors`)
for (const sector of hubSectors) {
  const page = await (await fetch(`${baseUrl}/api/hub/industry/${sector.code}`)).json()
  const listed = new Set([
    ...(page.companies?.rows ?? []).map(row => row.symbol),
    ...(page.unranked ?? []).map(company => company.symbol)
  ]).size
  expect(`/industry/${sector.code}`, 'header count == companies listed', page.sector?.companyCount === listed, `header ${page.sector?.companyCount} vs listed ${listed}`)
  expect(`/industry/${sector.code}`, 'chip count within 4 of the page', Math.abs(sector.companyCount - listed) <= 4, `chip ${sector.companyCount} vs page ${listed}`)
  const summary = summaryCounts.get(sector.code)
  expect(`/industry/${sector.code}`, 'upstream dividend-summary count agrees', summary === undefined || summary === sector.companyCount, `summary ${summary} vs chip ${sector.companyCount}`)
}

// 除權息月覽（2026-10-21）的試算規則與檔數：今年 1～12 月各一格；這個月之後的格子是試算、來源是去年同月，其餘是今年自己。每一格的檔數
// 要等於那個月清單裡的不重複代號數：檔數來自數據中台的每月檔數（monthly-counts），清單是另一支端點，這一條是兩支端點的對帳
const exMonths = await (await fetch(`${baseUrl}/api/hub/ex-dividend-months`)).json()
const exYear = Number(exMonths.current.slice(0, 4))
expect('/calendar/months', '12 cells of this year, in order', exMonths.cells.length === 12 && exMonths.cells.every((cell, index) => cell.month === `${exYear}-${String(index + 1).padStart(2, '0')}`))
for (const cell of exMonths.cells) {
  const estimated = cell.month > exMonths.current
  expect('/calendar/months', `${cell.month} estimated iff after ${exMonths.current}, from last year`, cell.estimated === estimated && cell.source === (estimated ? `${exYear - 1}${cell.month.slice(4)}` : cell.month), `${cell.estimated} ${cell.source}`)
  // 上游冷呼叫失敗（業務中台 502）時寫出狀態碼，不要看起來像檔數對不上
  const response = await fetch(`${baseUrl}/api/hub/ex-dividend-months?month=${cell.month}`)
  const { month, rows } = await response.json()
  const distinct = kind => new Set(rows.filter(row => !kind || row.kind === kind).map(row => row.symbol)).size
  expect('/calendar/months', `${cell.month} counts == distinct symbols in its list`, response.ok && month === cell.month && cell.counts.all === distinct() && ['common', 'preferred', 'etf'].every(kind => cell.counts[kind] === distinct(kind)), response.ok ? JSON.stringify(cell.counts) : `HTTP ${response.status}`)
}

if (failures.length) {
  console.log('FAILURES:')
  for (const failure of failures) console.log(`  ${failure}`)
  process.exit(1)
}
console.log('PASS: hub pages')
