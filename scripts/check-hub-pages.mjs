// Verification for the hub pages of the 2026-09-19 SEO build（/stock 個股總表, /industry/…, and
// later /rank/…, /screener/{slug}, /metrics/…）plus the landing page's new link sections — the
// sibling of check-stock-pages.mjs. Run with `node scripts/check-hub-pages.mjs` against a running
// `pnpm run dev`（BASE / HUB_PAGES_WIDTH to override）. Cookie-less contexts on purpose:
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
import { readFileSync } from 'node:fs'
import { siteOf } from '../shared/utils/sub-sites.ts'
import { BANNED_WORDS_PATTERN } from '../shared/utils/compliance-words.ts'
import { LEARN_LESSONS, learnLessonPaths, learnRealPath } from '../shared/utils/learn-lessons.ts'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

const baseUrl = process.env.BASE ?? 'http://localhost:3000'
const width = Number(process.env.HUB_PAGES_WIDTH ?? 1440)
// HUB_PAGES_ONLY=/learn：只跑路徑以它開頭的頁，與那一區自己的對帳（狀態碼那幾條照跑）。排行、類股、除權息月覽的對帳以前不管指定哪一頁都全跑：
// 2026-12-28 只看物價頁，卻把 50 個排行、34 個類股都讀了一遍
const only = process.env.HUB_PAGES_ONLY ?? ''
const wants = path => path.startsWith(only) || only.startsWith(path)
// 對著部署的網站逐一讀很多份資料時，中間隔 2～4 秒：過期的快取先回舊值、在背後才向上游重算，一個接一個讀，上游收到的是幾十個同時算
//（同日業務中台 DEV 28 個逾時、寄了告警信）。上游一支算 10 秒，同時也只有三、四個。大批跑之前先問上游是不是剛換版
const pause = () => (/localhost|127\.0\.0\.1/.test(baseUrl) ? null : new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 2000)))

// Emptied 2026-09-20: all three entries (股利穩健, 股價偏低, 不代表便宜或該買) were allowances for
// analysis-ts's own copy, and analysis-ts has since rewritten every one of them — they built the
// same banned-word regex into a pre-push scan on their side (20d5ba4b), so backend copy is now
// linted at its source rather than excused at ours. Verified here first, not taken on report: all
// three are gone from GET /metrics and GET /stocks/:symbol/badges, and both check scripts run
// clean with this list empty. Kept as an empty hook rather than deleted, since the next piece of
// compliance-reviewed backend phrasing that trips the regex will need it again.
const BACKEND_OWNED = []
// 普通股篩選的兩個進入點（2026-10-15 起在 /screener/common 底下）；景氣時鐘循環表的「在景氣時鐘上看」（?cycle=N，2026-10-18，canonical 不帶參數；
// 景氣時鐘 2026-10-21～12-26 是 /macro）
// 除權息月覽的熱力格是那個月清單的連結（?month=，2026-10-21，canonical 不帶參數）；手機的月份列多帶 #ex-months-list，換月後停在清單
const QUERY_LINK_ALLOW = [/^\/screener\/common\?(sector|template)=/, /^\/screener\/(common|etf|preferred)\?f=exDividendMonths(\.EOD)?(:|%3A)\d{1,2}$/, /^\/macro\/business-cycle-clock\?cycle=\d+/, /^\/calendar\/months\?month=\d{4}-\d{2}(#ex-months-list)?$/]

// Routes: expectations on the SSR HTML beyond the shared checks.
const ROUTES = [
  // 首頁的「依類股瀏覽」膠囊 2026-11-17 拿掉（使用者：已經包含在便當格裡），首頁不再直接連到類股頁；爬蟲經 /industries 每一列與
  // 頁尾沒列入的類股，連到各類股的殖利率頁（check-click-depth）
  { path: '/', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0 },
  // 2026-10-21 起類股首頁是指標速覽（圖卡＋其他類股），個股連結與公司表在 /companies 與 /dividend 兩面
  // 產業索引 2026-12-06 整個先隱藏（使用者：「整個產業索引功能請先註解掉。」），轉到首頁：類股與產業分析頁先不驗，恢復時打開下面幾列
  // { path: '/industry/24-semiconductor', stockLinksMin: 0, industryLinksMin: 30, tablesMin: 0 },
  // { path: '/industry/24-semiconductor/companies', stockLinksMin: 100, industryLinksMin: 0, tablesMin: 1 },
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
  // { path: '/industries', canonicalPath: '/industries/dividend', stockLinksMin: 0, industryLinksMin: 30, tablesMin: 0, noDescriptionWindow: true, noBreadcrumb: true },
  // 殖利率分析（2026-10-01 從 /industries 拆出來）。跟它的兄弟頁同樣沒有麵包屑，tablesMin 0
  // 也是刻意的：它的工作是那張圖，逐類股的數字原本在 /industries，硬塞一張重複的表只是為了過檢查。
  // { path: '/industries/dividend', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noDescriptionWindow: true, noBreadcrumb: true },
  // { path: '/industries/growth', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noDescriptionWindow: true, noBreadcrumb: true },
  // 營收與景氣（2026-10-10；10-24 從「景氣敏感度」改名）：圖後有一張依類股代號排的表，每列連到類股頁
  // { path: '/industries/cycle', stockLinksMin: 0, industryLinksMin: 30, tablesMin: 1, noDescriptionWindow: true, noBreadcrumb: true },
  // 景氣敏感度（2026-10-24，股價對景氣同時指標的斜率）：圖後一張依名次排的表，每列連到類股頁。2026-11-04 先隱藏（導到 /industries/cycle），
  // 恢復時打開這一行
  // { path: '/industries/sensitivity', stockLinksMin: 0, industryLinksMin: 30, tablesMin: 1, noDescriptionWindow: true, noBreadcrumb: true },
  // 安盈總經的頁面不連到任何公司或類股，兩個連結下限是刻意的 0
  { path: '/macro', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/loan', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0 },
  { path: '/loan/rate-check', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/loan/payoff-order', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 2 },
  { path: '/loan/compare', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/loan/prepayment-penalty', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  // 自己有 route file 的總經頁逐一列出：它們不在 [slug] 模板上，抽樣模板成員碰不到。
  { path: '/macro/business-cycle-clock', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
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
  { path: '/macro/purchasing-managers-index', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/macro/export-orders', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 2 },
  { path: '/macro/housing', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  // 職業薪水（2027-01-01）：總表收在「打開表格」裡；一種職業的頁面連回那張表，自己沒有表
  { path: '/macro/occupations', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/macro/occupations/nurse', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0 },
  { path: '/macro/occupations/civil-servant', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  { path: '/macro/occupations/teacher', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1 },
  // 新手專區（2026-12-04 改版）：首頁是七堂課；舊版的指標教學頁、六組、指標辭典 2026-12-06 淘汰（下面的轉址）
  { path: '/learn', stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0 },
  // 七堂課：每一堂的開場、每一步、小結各一頁（假設的店，沒有個股列表；小結連到台積電的指標頁）
  ...LEARN_LESSONS.flatMap(learnLessonPaths).map(path => ({ path, stockLinksMin: 0, industryLinksMin: 0, tablesMin: 0, noStockLinks: true })),
  // 小結之後「換成真的公司」（2026-12-05）：一張對照表，名詞連到台積電的指標頁；不給收錄
  ...LEARN_LESSONS.filter(lesson => lesson.recap?.realRows).map(lesson => ({ path: learnRealPath(lesson.slug), stockLinksMin: 0, industryLinksMin: 0, tablesMin: 1, noStockLinks: true, noindex: true }))
]

const STATUS_CASES = [
  // 產業索引 2026-12-06 整個先隱藏（使用者：「整個產業索引功能請先註解掉。」）：產業分析頁與類股頁都 302 到首頁，類股網址自己的 301、404 先不驗；
  // 恢復時拿掉這兩列、打開下面註解掉的類股網址
  { path: '/industries', status: 302, location: '/' },
  { path: '/industry/24-semiconductor', status: 302, location: '/' },
  // { path: '/industry/24-wrong', status: 301, location: '/industry/24-semiconductor' },
  // { path: '/industry/99-x', status: 404 },
  // 不在總經註冊表裡的網址 404（2026-10-11 刪掉的頁 2026-11-24 加回來，用原本的網址）
  { path: '/macro/nope', status: 404 },
  { path: '/macro/occupations/nope', status: 404 },
  // 股票風險溢酬 2026-12-05 拿掉，舊網址 301 到安盈總經首頁
  { path: '/macro/equity-risk-premium', status: 301, location: '/macro' },
  // 景氣時鐘 2026-12-26 從首頁搬回自己的網址
  { path: '/macro?cycle=15', status: 301, location: '/macro/business-cycle-clock?cycle=15' },
  // A registered sector code with zero LISTED members — see the ROUTES comment above.
  // { path: '/industry/13-electronics-legacy', status: 404 },
  // { path: '/industry/19-conglomerate', status: 404 },
  // { path: '/industry/abc', status: 404 },
  { path: '/rank/nope', status: 404 },
  { path: '/screener/common/nope', status: 404 },
  // 條件說明頁 2026-11-26 收進選股策略頁：舊網址 301 到那一組的段落，換過的代稱轉到新的；2026-12-22 拿掉的那幾組轉到頁首
  { path: '/screener/common/pe-pb', status: 301, location: '/screener/strategies#pe-pb' },
  { path: '/screener/common/low-pe-low-pb', status: 301, location: '/screener/strategies#pe-pb' },
  { path: '/screener/common/low-pb-financial-strength', status: 301, location: '/screener/strategies' },
  { path: '/screener/common/high-yield-financial-strength', status: 301, location: '/screener/strategies' },
  // 用分數篩的四個範本 2026-11-10 拿掉，說明頁接回篩選頁
  ...['financial-resilience', 'earnings-quality', 'turnaround', 'growth-momentum'].map(slug => ({ path: `/screener/common/${slug}`, status: 301, location: '/screener/common' })),
  { path: '/screener/nope', status: 404 },
  // 舊版新手專區（2026-12-06 淘汰，使用者：「我認為舊版本的新手專區可以全部刪掉了」）：六組 → 問同一題的那一堂，指標 → 教它的那一步，
  // 配息從哪來 → 同一家公司的第 1 堂對照頁，其餘回新手專區（retiredLearnTarget）
  { path: '/learn/glossary', status: 301, location: '/learn' },
  { path: '/learn/safety', status: 301, location: '/learn/lessons/safety' },
  { path: '/learn/cash-quality', status: 301, location: '/learn/lessons/cash' },
  { path: '/learn/gross-margin', status: 301, location: '/learn/lessons/earnings/2' },
  { path: '/learn/dupont', status: 301, location: '/learn' },
  { path: '/learn/nope', status: 301, location: '/learn' },
  { path: '/learn/dividend-source/2330', status: 301, location: '/learn/lessons/earnings/real/2330' },
  // 2026-10-12 搬到 /learn，沒有對外發布所以不轉址
  { path: '/metrics', status: 404 },
  // The metric-page catch-all (app/pages/stock/[code]/[slug].vue, 2026-09-20) must throw a real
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
// 這兩段排在 ROUTES 之前：真的查業務中台，跑過幾十條路由之後同一台機器上的查詢會慢好幾倍（2026-10-02 量過）。check-stock-pages 也別接在前面跑
// 官方範本帶著數字（2026-12-28），按了「列出符合的公司」才查（2026-12-29）：?template 與挑選畫面打開時條件上看得到範圍、沒有查也沒有名單、網址不變；
// 按了才列出來，網址換成篩選本身（?f=…）。第一列等到出現為止（業務中台忙的時候要好幾秒），逾時就 FAIL
async function openedTemplate(name, page, calls) {
  const list = page.getByRole('button', { name: '列出符合的公司' })
  await list.waitFor({ state: 'visible', timeout: 60000 }).catch(() => {})
  await page.waitForTimeout(1500)
  expect(name, 'nothing is listed before the press', calls.length === 0 && await page.locator('.el-table__body tbody tr:visible, .smt-card:visible').count() === 0, screenerCallText(calls))
  expect(name, 'the URL does not carry the screen yet', !new URL(page.url()).search.includes('f='), new URL(page.url()).search)
  await list.click()
  const start = Date.now()
  const appeared = await page.locator('.el-table__body tbody tr:visible, .smt-card:visible').first().waitFor({ state: 'visible', timeout: 60000 }).then(() => true).catch(() => false)
  expect(name, 'result rows', appeared, `${Date.now() - start}ms ${screenerCallText(calls)}`)
  const values = await page.locator('.screener-shell__conditions-inline .condition-pill__value').allTextContents()
  expect(name, 'every condition carries its range', values.length > 1 && values.every(text => !text.includes('設定範圍')), values.join('、'))
  expect(name, 'no dialog', await page.evaluate(() => document.querySelector('.el-dialog[aria-modal="true"]') === null))
  await page.getByRole('button', { name: '存成我的篩選' }).waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
  expect(name, 'can be saved', await page.getByRole('button', { name: '存成我的篩選' }).isVisible())
  const search = new URL(page.url()).search
  expect(name, 'the URL carries the screen itself (?f=)', !search.includes('template=') && search.includes('f='), search)
}
if (wants('/screener/common')) {
  const name = '/screener/common?template=pe-pb'
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(String(error).slice(0, 160)))
  const calls = watchScreenerCalls(page)
  await page.goto(`${baseUrl}${name}`, { waitUntil: 'load', timeout: 180000 })
  await openedTemplate(name, page, calls)
  expect(name, 'no page errors', pageErrors.length === 0, pageErrors.join(' | '))
  console.log(`${name}: ${failures.some(failure => failure.startsWith(`${name} `)) ? 'FAIL' : 'ok'}`)
  await context.close()
}
// 挑選畫面（2026-09-19 取代一進站就彈出的對話框）：進站沒有彈窗，格子在頁面上，點一格就打開那一組
if (wants('/screener/common')) {
  const name = '/screener/common (guest picker)'
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(String(error).slice(0, 160)))
  const calls = watchScreenerCalls(page)
  // 手機 PageSpeed 的 LCP 就是這片格子：要在伺服器的 HTML 裡（2026-11-13，ScreenerPageShell 的 guestReady），不等 hydration 與 Firebase
  const serverHtml = await (await fetch(`${baseUrl}/screener/common`)).text()
  expect(name, 'tiles in the server HTML', serverHtml.includes('guest-picker__tile'))
  await page.goto(`${baseUrl}/screener/common`, { waitUntil: 'load', timeout: 180000 })
  await page.locator('.guest-picker__tile').first().waitFor({ state: 'visible', timeout: 60000 })
  // hydration 之前點了沒反應
  await page.waitForFunction(() => document.getElementById('__nuxt')?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false, null, { timeout: 60000 })
  expect(name, 'no dialog on load', await page.evaluate(() => document.querySelector('.el-dialog[aria-modal="true"]') === null))
  // 留五組（2026-12-22，使用者經管理站台）。格子只有名稱（2026-11-27）：說明在選股策略頁，格子下面一行連過去；有句讀就是說明又被寫進格子了
  const tileTexts = await page.locator('.guest-picker__tile').allTextContents()
  expect(name, 'five groups', tileTexts.length === 5, tileTexts.join('、'))
  expect(name, 'tiles carry the name only', tileTexts.every(text => !/[，。；—]/.test(text)), tileTexts.find(text => /[，。；—]/.test(text))?.trim().slice(0, 40))
  expect(name, 'one link to the strategies page', await page.locator('.guest-picker a[href="/screener/strategies"]').count() === 1)
  await page.locator('.guest-picker__tile').first().click()
  await openedTemplate(name, page, calls)
  expect(name, 'no page errors', pageErrors.length === 0, pageErrors.join(' | '))
  console.log(`${name}: ${failures.some(failure => failure.startsWith(`${name} `)) ? 'FAIL' : 'ok'}`)
  await context.close()
}

// Disallow 是開頭相同就擋（2026-12-27，為個人月曆寫的 /calendar 擋掉了公開的 /calendar/months）
const DISALLOWED = [...readFileSync(new URL('../public/_robots.txt', import.meta.url), 'utf8').matchAll(/^Disallow: *(\S+)/gm)].map(match => match[1])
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
  expect(route.path, 'title brand', title.endsWith(`｜${siteOf(route.path).name}`) || route.path === '/', title)
  expect(route.path, 'title length ≤ 32', route.path === '/' || cjkLength(title) <= 32, `${cjkLength(title)}`)
  // 同一句問句不接兩次（新手專區一步的標題本身就是「營收是什麼？」時，分頁標題不寫成「營收是什麼？營收是什麼？」，2026-12-06）
  expect(route.path, 'title repeats no question', !/([^？]+？)\1/.test(title), title)
  // Length window only for indexable pages（a noindex page still gets a description, just not a
  // search-snippet-tuned one）; the landing page keeps its own hand-written copy.
  expect(route.path, 'description 60–90', route.path === '/' || route.noindex || route.noDescriptionWindow || (cjkLength(description) >= 60 && cjkLength(description) <= 90), `${cjkLength(description)}`)
  // canonicalPath：同一份內容掛在兩個網址時，指向標準的那一個（/industries 畫殖利率分析）
  expect(route.path, 'self canonical', canonical === `${baseUrl}${route.canonicalPath ?? route.path}` && !canonical.includes('?'), canonical)
  // 各網站的首頁寫站名（搜尋結果上的網站名稱），其他頁寫麵包屑
  const site = siteOf(route.path)
  if (route.path === site.home) expect(route.path, 'WebSite name', ssr.includes(`"@type":"WebSite","name":"${site.name}"`))
  else expect(route.path, 'BreadcrumbList', route.noBreadcrumb || ssr.includes('"BreadcrumbList"'))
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
  expect(route.path, 'robots.txt 沒有擋', route.noindex || !DISALLOWED.some(prefix => route.path.startsWith(prefix)))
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
const rankSlugs = wants('/rank') ? [...(await (await fetch(`${baseUrl}/rank`)).text()).matchAll(/href="\/rank\/([a-z0-9-]+)"/g)].map(match => match[1]) : []
if (wants('/rank')) expect('/rank', 'rank slugs discovered', rankSlugs.length > 0, `${rankSlugs.length}`)
for (const slug of new Set(rankSlugs)) {
  await pause()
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
if (wants('/industr')) {
  const hubSectors = await (await fetch(`${baseUrl}/api/hub/sectors`)).json()
  const dividendSummary = await (await fetch(`${baseUrl}/api/hub/sector-dividend-summary`)).json()
  const summaryCounts = new Map((dividendSummary.entries ?? []).map(sector => [sector.sectorCode, sector.companyCount]))
  expect('/api/hub/sectors', 'sectors discovered', hubSectors.length > 0, `${hubSectors.length}`)
  // 持股股利 5 年成長率是 /industries/dividend 的橫軸（2026-11-04 有 32 個類股超過 5 家）：上游沒數字時頁面照樣 200，只是圖和手機的表都不見
  const holderSectors = (dividendSummary.entries ?? []).filter(sector => sector.holdingDividendGrowthRate5y?.count >= 5).length
  expect('/industries/dividend', 'holder growth axis has values', holderSectors >= 25, `${holderSectors} sectors`)
  // 類股頁自己列幾家：產業索引隱藏的時候（2026-12-06 起轉到首頁）沒有人看得到那些頁，不讀；重新打開就自己恢復
  const industriesOpen = (await fetch(`${baseUrl}/industries`, { redirect: 'manual' })).status === 200
  for (const sector of hubSectors) {
    const summary = summaryCounts.get(sector.code)
    expect(`/industry/${sector.code}`, 'upstream dividend-summary count agrees', summary === undefined || summary === sector.companyCount, `summary ${summary} vs chip ${sector.companyCount}`)
    if (!industriesOpen) continue
    await pause()
    const page = await (await fetch(`${baseUrl}/api/hub/industry/${sector.code}`)).json()
    const listed = new Set([
      ...(page.companies?.rows ?? []).map(row => row.symbol),
      ...(page.unranked ?? []).map(company => company.symbol)
    ]).size
    expect(`/industry/${sector.code}`, 'header count == companies listed', page.sector?.companyCount === listed, `header ${page.sector?.companyCount} vs listed ${listed}`)
    expect(`/industry/${sector.code}`, 'chip count within 4 of the page', Math.abs(sector.companyCount - listed) <= 4, `chip ${sector.companyCount} vs page ${listed}`)
  }
}

// 除權息月覽（2026-10-21）的試算規則與檔數：今年 1～12 月各一格；這個月之後的格子是試算、來源是去年同月，其餘是今年自己。每一格的檔數
// 要等於那個月清單裡的不重複代號數：檔數來自數據中台的每月檔數（monthly-counts），清單是另一支端點，這一條是兩支端點的對帳
if (wants('/calendar/months')) {
  const exMonths = await (await fetch(`${baseUrl}/api/hub/ex-dividend-months`)).json()
  const exYear = Number(exMonths.current.slice(0, 4))
  expect('/calendar/months', '12 cells of this year, in order', exMonths.cells.length === 12 && exMonths.cells.every((cell, index) => cell.month === `${exYear}-${String(index + 1).padStart(2, '0')}`))
  for (const cell of exMonths.cells) {
    await pause()
    const estimated = cell.month > exMonths.current
    expect('/calendar/months', `${cell.month} estimated iff after ${exMonths.current}, from last year`, cell.estimated === estimated && cell.source === (estimated ? `${exYear - 1}${cell.month.slice(4)}` : cell.month), `${cell.estimated} ${cell.source}`)
    // 上游冷呼叫失敗（業務中台 502）時寫出狀態碼，不要看起來像檔數對不上
    const response = await fetch(`${baseUrl}/api/hub/ex-dividend-months?month=${cell.month}`)
    const { month, rows } = await response.json()
    const distinct = kind => new Set(rows.filter(row => !kind || row.kind === kind).map(row => row.symbol)).size
    expect('/calendar/months', `${cell.month} counts == distinct symbols in its list`, response.ok && month === cell.month && cell.counts.all === distinct() && ['common', 'preferred', 'etf'].every(kind => cell.counts[kind] === distinct(kind)), response.ok ? JSON.stringify(cell.counts) : `HTTP ${response.status}`)
  }
}

if (failures.length) {
  console.log('FAILURES:')
  for (const failure of failures) console.log(`  ${failure}`)
  process.exit(1)
}
console.log('PASS: hub pages')
