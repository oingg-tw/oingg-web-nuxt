// Verification for the /stock/:code pages' accessibility + SEO structure (2026-09-19 redesign),
// run with `node scripts/check-stock-pages.mjs` against
// a running `pnpm run dev` (defaults to http://localhost:3000 and symbol 2330; override with
// BASE / STOCK_PAGES_SYMBOL / STOCK_PAGES_WIDTH). Cookie-less contexts on purpose: that is what every
// crawler and every first-time visitor gets (see StockPageNav.vue's own comment).
//
// Per route it checks the server-rendered HTML (one <h1>, a h1→h2→h3 outline with no skipped
// level, the three labelled <nav>s, BreadcrumbList JSON-LD, a <title>, no `?tab=`) and, after
// hydration, that the「資料摘要與來源」text is identical to the SSR text (a mismatch there is the
// hydration bug useStockPageDigest/stock-digest.ts are built to avoid), that no page error fired,
// and axe (wcag2a/wcag2aa/best-practice) reports nothing beyond the app-shell issues on record.
// 公司健檢 (and its own anchor-nav / chart-figure checks) was removed 2026-09-19 when that page
// was unpublished (the page file is gone since; git history has it). /dividend gets
// a slightly higher table floor (2, not 1) since it's the thickest of the remaining pages.
import { STATEMENT_DEFINITIONS, statementPeriodLabel } from '../app/utils/financial-statement-rows.ts'
import { BANNED_WORDS_PATTERN } from '../shared/utils/compliance-words.ts'
import { METRIC_PAGES } from '../shared/utils/metric-pages.ts'
import { isOneChartOneTable, pageShape } from './page-shape.mjs'
import { STOCK_DOCUMENTS } from './site-routes.mjs'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

const baseUrl = process.env.BASE ?? 'http://localhost:3000'
const symbol = process.env.STOCK_PAGES_SYMBOL ?? '2330'
// 1440 = desktop shell (rail + desktop header); 375 = phone shell. Both are the same DOM
// (AppShell.vue), only CSS differs, so a run at each width is the whole matrix.
const width = Number(process.env.STOCK_PAGES_WIDTH ?? 1440)
// The registry-backed routes are DERIVED from shared/utils/metric-pages.ts rather than listed here.
// This used to be one hand-maintained array holding all 40, which made it a second copy of the page
// list: pulling /consecutive-profit-years and /earnings-to-record-high on 2026-09-22 left it
// pointing at two routes that now 404, and the run died waiting for a nav that a 404 never renders.
// Deriving it means a registry change can't leave this behind — the same「one registry decides what
// exists」rule the sitemap, the page components and check-metric-copy-drift.mjs already follow.
const registrySlugs = METRIC_PAGES.map(page => `/${page.slug}`)
const METRIC_ROUTES = new Set(registrySlugs)

// Routes with their own page file, which no registry knows about.
const FIXED_ROUTES = ['', ...STOCK_DOCUMENTS]

// 迭代時只跑受影響的那幾頁（2026-09-29）。`STOCK_PAGES_ROUTES=roic,metrics` 逗號分隔，`index` 指
// 個股首頁。跟 STOCK_PAGES_WIDTH／STOCK_PAGES_SYMBOL 同一個慣例。實測 2 條 29 秒，整份是 68 條 × 兩個寬度。
//
// **在 Git Bash（Windows）要用不帶斜線的寫法**：`STOCK_PAGES_ROUTES=/roic` 會被 MSYS 的路徑轉換
// 改寫成 `C:/Program Files/Git/roic`，而那看起來就像使用者打錯字。解析兩種都收，但帶斜線的那種
// 在這個環境下會壞，所以文件與註解一律寫不帶斜線的形式。
//
// 為什麼值得做：整份是 68 條路由 × 真瀏覽器 + axe，而且要跑 1440 與 375 兩個寬度；多數改動只碰
// 一到三頁，卻每次都付全額。**提交前仍然要跑完整份**——這個變數是給迭代用的，不是給提交用的。
//
// 寫錯的代號不會靜靜跑 0 條：對不上任何已知路由時直接結束並印出可用清單，否則「全部通過」會變成
// 「什麼都沒跑」，那正是 check-metric-identities 那種永遠 exit 0 的檢查最糟的失效形狀。
// 只有銀行與金控有的頁（2026-11-20 起；資產組成 11-21）：其他代號點進去是不適用的說明、noindex，沒有圖表與三個問句，所以只在這幾個代號下跑
//（STOCK_PAGES_SYMBOL=2881 或 2801）。指標頁的讀登記表的 bankOnly：11-22 加的資本適足率、逾期放款比率、備抵呆帳覆蓋率三頁沒列進這裡，
// 用 2330 跑整份時這三頁一直是紅的（2026-11-27 才發現，這支不在 pre-push 裡）
const BANK_ONLY_ROUTES = new Set(['/net-revenue', '/net-revenue-composition', '/asset-composition', ...METRIC_PAGES.filter(page => page.bankOnly).map(page => `/${page.slug}`)])
const BANK_SYMBOLS = new Set(['2801', '2834', '2881', '2882', '2891'])
const ALL_ROUTES = [...FIXED_ROUTES, '/net-revenue-composition', '/asset-composition', ...registrySlugs].filter(route => !BANK_ONLY_ROUTES.has(route) || BANK_SYMBOLS.has(symbol))
// 掛 StockMetricGuide 的路由：四個關係頁加上所有指標／徽章頁（2026-10-12）
const GUIDE_ROUTES = new Set(['/audit-and-funds', '/dupont', '/cash-cycle', '/margins', '/dividend-fill', '/guarantees', '/investments', '/six-dimensions', '/cyclicality', '/ulcer-index', '/52-week-high', ...registrySlugs])
const routeFilter = (process.env.STOCK_PAGES_ROUTES ?? '')
  .split(',')
  .map(entry => entry.trim())
  .filter(Boolean)
  .map(entry => (entry === 'index' ? '' : entry.startsWith('/') || entry === '' ? entry : `/${entry}`))
const ROUTES = routeFilter.length ? ALL_ROUTES.filter(route => routeFilter.includes(route)) : ALL_ROUTES
if (routeFilter.length && ROUTES.length !== routeFilter.length) {
  const unknown = routeFilter.filter(entry => !ALL_ROUTES.includes(entry))
  console.error(`STOCK_PAGES_ROUTES 有對不上的路由：${unknown.join(', ')}`)
  console.error(`可用的有 ${ALL_ROUTES.length} 條：${ALL_ROUTES.map(route => route || '(個股首頁)').join(' ')}`)
  process.exit(2)
}
if (routeFilter.length) console.log(`只跑 ${ROUTES.length} / ${ALL_ROUTES.length} 條路由（STOCK_PAGES_ROUTES）`)
// /operating-margin and /net-profit-margin joined 2026-09-21 with the 財報三率 nav group. The
// former shipped the same day its catalog description/limitations/misreadings were still null,
// which cost it the caveats section (then titled「看營業利益率要注意什麼？」, renamed 2026-09-30 to
//「營業利益率要跟誰比、什麼時候會看錯？」) — 3 question <h2>s rather than the other metric
// pages' 4 — still over the floor below, which is why no exemption was needed) and put `noindex`
// on it. analysis-ts filled that copy in (face95d8) and 業務中台 re-synced the same day, verified
// live here: all four sections render and the page-level noindex is gone. Kept as a note because
// it is the second time a metric page shipped ahead of its copy（`eps` was the first）and the
// template's "render what exists" design is what made both safe.
// Every axe violation is a failure — the four app-shell rules that used to be allow-listed here
// (header menubar children, header search aria-activedescendant, footer inside main, skip
// links/logo outside landmarks) were fixed with the single-layout merge on 2026-09-19.
const KNOWN_SHELL_RULES = new Set()

function stripComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '')
}

// 個股頁頁尾（StockPageFooter，2026-10-11 統一）：每頁恰好一個，只有 <p>／<a>、沒有巢狀 div，所以非貪婪比對到第一個 </div> 就是它。
// 比對時拿掉所有空白：SSR 的標籤邊界與 innerText 的換行不一樣，中文頁尾裡也沒有有意義的空白
function lastH2BeforeFooter(html) {
  const footerAt = html.indexOf('class="stock-page-footer"')
  const before = footerAt === -1 ? '' : html.slice(0, footerAt)
  return before.slice(before.lastIndexOf('<h2')).match(/^<h2[^>]*>/)?.[0] ?? ''
}

function footerBlocks(html) {
  return [...stripComments(html).matchAll(/<div[^>]*class="stock-page-footer"[^>]*>([\s\S]*?)<\/div>/g)].map(match => match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ''))
}

// 表格標題（2026-10-13 統一，使用者：「每個表格的標題文字內容都不太一樣」，選了 caption 一律藏起來）：每張 data-ssr-table
// 都有 visually-hidden 的 caption；包在 SharedTable 裡的，捲動區的名稱就是 caption 的開頭（徽章表的 caption 在表名後
// 多一段給螢幕閱讀器的結構說明）。回傳不合格的說明，空陣列＝全部合格。
function tableTitleProblems(html) {
  const text = value => value.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim()
  const problems = []
  for (const match of html.matchAll(/(?:aria-label="([^"]*)，可左右捲動"[^>]*>\s*)?<table[^>]*data-ssr-table[^>]*>\s*(?:<caption([^>]*)>([\s\S]*?)<\/caption>)?/g)) {
    const [, label, captionAttrs, caption] = match
    if (caption === undefined) problems.push('table without caption')
    else if (!/class="(?:[^"]* )?visually-hidden[ "]/.test(captionAttrs)) problems.push(`visible caption: ${text(caption)}`)
    else if (label !== undefined && !text(caption).startsWith(text(label))) problems.push(`label ≠ caption: ${text(label)} | ${text(caption)}`)
  }
  return problems
}

// CJK-equivalent length: a full-width character counts 1, anything else 0.5（Google's title/
// snippet width is pixel-based; this is the usual approximation for a mixed-script string）.
function cjkLength(text) {
  let length = 0
  for (const char of text) length += /[　-鿿＀-￯]/.test(char) ? 1 : 0.5
  return length
}

// The compliance register's banned words (BANNED_WORDS_PATTERN), scanned over the page's own visible text — the footer's
// legal disclaimer（「不構成…目標價」）is dropped first.

function visibleText(html) {
  return stripComments(html)
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
}

// 計算依據描述的必須是頁面講的那個數字（2026-12-02）：有那一段時，結果列有數值，期別跟頁面同一種，年度頁只寫年。3644 的年度股利保障倍數
// 無法計算時，表格曾經列出近四季 2026 Q3 的輸入、結果寫「無法計算｜2026 Q3（年度）」（溯源沒帶期別、頁面沒有數字時不對帳）
function provenanceProblem(ssr, route) {
  const table = ssr.match(/<table[^>]*stock-provenance__table[\s\S]*?<\/table>/)?.[0]
  const row = table?.match(/<tr[^>]*class="seo-table__result"[^>]*>([\s\S]*?)<\/tr>/)?.[1]
  if (!row) return table ? 'no result row' : null
  // 期別寫在名稱底下的小字（2026-12-22）
  const period = row.match(/<span[^>]*class="seo-table__sub"[^>]*>([\s\S]*?)<\/span>/)?.[1].trim() ?? ''
  const value = row.match(/<td[^>]*>([\s\S]*?)<\/td>/)?.[1].replace(/<[^>]+>/g, '').trim() ?? ''
  if (['無法計算', '不適用', '尚無資料', '－'].includes(value)) return `result without a value: ${value}`
  const timeframe = METRIC_PAGES.find(page => `/${page.slug}` === route)?.timeframe
  // 照型錄自動開的頁（不在登記表）：結果列的期別就是答句寫的資料期間
  const answered = visibleText(ssr).match(/資料期間\s*(\d{4}(?: Q\d| 年))/)?.[1]
  const fits = !timeframe ? !answered || period.startsWith(answered) : timeframe === 'FY' ? /^\d{4} 年（年度）$/.test(period) : !/^\d{4} 年（/.test(period)
  return fits ? null : `result period ${period} on a ${timeframe} page`
}

function outlineIsValid(order) {
  let previous = 0
  for (const level of order) {
    if (level > previous + 1) return false
    previous = level
  }
  return true
}


const browser = await chromium.launch()
const failures = []
for (const route of ROUTES) {
  const url = `${baseUrl}/stock/${symbol}${route}`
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
  const questionH2s = [...ssr.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(m => m[1].replace(/<[^>]+>/g, '').trim()).filter(text => text.endsWith('？'))
  // 頁面自己 noindex（2026-11-28）：不適用或沒有資料的公司只寫一句原因（國泰金的景氣循環度、背書保證，長榮航的營業費用組成），
  // 下面三條給搜尋結果看的下限（描述長度、三個問句、一張表）對它不適用；硬湊標題或表格就是那兩條註解反對的事。原本用 2330 跑整份
  // 碰不到這種頁，換金融股或 2618 跑才紅。環境層級的 noindex（本機、DEV）帶 data-hint="Site Config"，不算
  const ownNoindex = /<meta name="robots" content="noindex[^"]*"(?![^>]*data-hint)[^>]*>/.test(ssr)
  const banned = [...new Set([...visibleText(ssrHtml).matchAll(BANNED_WORDS_PATTERN)].map(m => m[0]))]
  // No sideways scroll. A transformed element still contributes scrollable overflow, and this repo
  // has shipped that bug once already（「反覆點選功能選單與上一頁按鈕…跑出橫向的scrollbar」, measured
  // scrollWidth 750 at a 390px viewport — AppShell.vue）. Nothing in scripts/ checked
  // for it until 2026-09-25, when a nine-slot 300%-wide track was added to /dividend-source. +1 for
  // sub-pixel layout rounding.
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

  const checks = {
    noSidewaysScroll: horizontalOverflow <= 1,
    h1: (ssr.match(/<h1[\s>]/g) ?? []).length === 1,
    outline: outlineIsValid([...ssr.matchAll(/<h([1-3])[\s>]/g)].map(m => Number(m[1]))),
    navs: ['個股頁面', '麵包屑'].every(label => ssr.includes(`aria-label="${label}"`)),
    breadcrumbJsonLd: ssr.includes('"BreadcrumbList"'),
    title: title.endsWith('｜安盈選股'),
    // The SEO build's document rules: entity-first title ≤ 32 CJK-equivalent characters, a
    // 60–90 description, at least three question-form <h2>s, none of the register's banned words.
    titleLength: cjkLength(title) <= 32,
    // Built from the symbol's own numbers, so the floor is soft（a sparse symbol has fewer
    // clauses）; the 90 ceiling is the hard one.
    descriptionLength: ownNoindex || (cjkLength(description) >= 50 && cjkLength(description) <= 90),
    // Three question-form <h2>s for most pages — the question → answer document shape the SEO
    // build established. The index route is the exception from 2026-09-20: four of its five
    // sections were removed by direct instruction over that one day（是什麼公司／同業有哪些／
    // 在全市場排第幾／常見問題）, leaving one question plus the 資料摘要與來源 appendix.
    // It is now a single-topic page BY DECISION, not a thin one — it still server-renders the
    // full badge table and the digest. Raising it back to 3 would mean inventing headings to
    // satisfy a number, which is the same anti-pattern the ssrTables comment below rejects.
    // If more sections ever return here, put this back to a flat 3.
    // /metrics 同樣是決定不是變薄（2026-10-07「釘選的指標會跟著我的帳號嗎？ 這個區塊拿掉」），剩
    // 「有哪些數字可以看？」與「是哪一期的？」兩問；理由同上，不發明第三個標題。
    // 首頁（''）2026-10-18 起是指標速覽：兩問（自選指標最新是多少、是哪一期的），表格由預設釘選在伺服器端畫出來
    // /financial-statements 2026-10-14 起是稽核用的三大財務報表本身（「主角是 "三大財務報表"」），剩「每一期是多少」與「多久更新」兩問
    questionH2s: ownNoindex || questionH2s.length >= (route === '' ? 1 : route === '/metrics' || route === '/financial-statements' ? 2 : 3),
    // 路由沒有豁免（2026-09-28；頁面自己 noindex 的除外，見 ownNoindex）。唯一一個曾經豁免的是 /f-score，而那一頁已經刪掉——它和
    // /graham-number、/peg 是當時僅有的三個「只有徽章那一列連得到」的頁（「徽章不要歷史，有歷史的
    // 只有指標」）。所以這一行現在對每一條路由都是同一個條件。
    //
    // The index route ('') is 指標速覽 since 2026-10-18: its table is SSR-rendered from the default pins.
    // /ulcer-index 2026-12-05 起沒有表：使用者在設計圖選 B，問到「歷史要不要放表格」選「不放」（每月一個數字 132 個月太長，年底值又跟圖重複）；
    // 四個數字在第一張卡片上、伺服器端就有，歷史在圖上。/52-week-high（2026-12-22）同理：每個月底一個數字，最新一天在答句
    ssrTables: ownNoindex || route === '/ulcer-index' || route === '/52-week-high' || (ssr.match(/<table[^>]*data-ssr-table/g) ?? []).length >= 1,
    // /dividend 原本要兩張表（每季配息＋歷年股利）；2026-10-15 改成一頁一張表（使用者：「一個指標只能留一個表」），跟其他頁同一個下限
    // 每頁恰好一個頁尾，且有免責（2026-10-11 使用者：「個股瀏覽頁面的底部希望可以統一元件去管理」，免責每頁都放）。
    // 兩句免責都含「不代表本站對」：個股頁的那句與徽章頁的那句。資料來源那一行不強制——/metrics 是連結目錄，沒有數字就不列來源。
    footer: footerBlocks(ssrHtml).length === 1 && footerBlocks(ssrHtml)[0].includes('不代表本站對'),
    // 通則區（StockMetricGuide：定義／變大或變小／怎麼看會看錯）緊接在頁尾前面（2026-10-12「抓出來統一的是 "指標定義"
    // "怎麼看"，這邊要讓頁尾的連結有意義」）：頁尾前最後一個 h2 必須是通則區的段落。只看有通則區的路由。
    guideBeforeFooter: !GUIDE_ROUTES.has(route) || /id="[^"]*-definition-heading"/.test(lastH2BeforeFooter(ssr)),
    // 教學搬到新手專區之後（2026-10-12「把教學、說明與指標頁面分開」），個股頁不再有「變大或變小」「什麼時候會看錯」那兩段
    noGuideTeaching: !/id="stock-[a-z-]+-(howto|reading)-heading"/.test(ssr),
    tableTitles: tableTitleProblems(ssr).length === 0,
    // 指標頁一圖一表（2026-10-15，使用者：「請加入測試 確保指標頁面 一圖 一表」）。圖＝SharedChartCard（個股頁的圖只能由它包，見 CLAUDE.md），
    // 表＝不是審計的 data-ssr-table（計算依據標 data-ssr-table="audit"，2026-10-14 決定保留，不算在內）。徽章頁沒有歷年表（「徽章頁不用歷史」）。
    // 至多各一；有歷年表就一定要有那張圖（資料不夠畫圖的公司兩者都不出現，不算失敗）。
    oneChartOneTable: !METRIC_ROUTES.has(route) || isOneChartOneTable(pageShape(ssr), 1),
    noTabQuery: !ssr.includes('?tab='),
    description: /<meta name="description" content="[^"]{20,}"/.test(ssr),
    provenance: provenanceProblem(ssr, route) === null
  }
  if (!checks.provenance) console.log(`${route || '/'}: provenance: ${provenanceProblem(ssr, route)}`)
  // Reported, not failed: on these pages a banned word can only come from a backend-owned string
  //（a badge's summary/detail, a group name）— this app's own copy is built by the pure builders in
  // app/utils/stock-*.ts. The list goes to analysis-ts in one batch（the user is revising the badge
  // texts anyway）; the hub-page check, whose copy is all ours, fails on them.
  if (banned.length) console.log(`${route || '/'}: WARNING banned words in SSR text: ${banned.join(',')}`)
  for (const problem of tableTitleProblems(ssr)) console.log(`${route || '/'}: table title: ${problem}`)
  if (!checks.oneChartOneTable) console.log(`${route || '/'}: one chart one table: ${JSON.stringify(pageShape(ssr))}`)
  if (!checks.titleLength || !checks.descriptionLength) console.log(`${route || '/'}: title ${cjkLength(title)} / description ${cjkLength(description)}`)

  await page.goto(url, { waitUntil: 'load', timeout: 180000 })
  // Two real `nav[aria-label="個股頁面"]` elements exist simultaneously since 2026-09-21 (one per
  // width, pure CSS decides which renders — StockPageNav.vue's own top comment).
  //
  // At phone width the visible one now lives inside a closed <details> (2026-09-23, the bottom
  // sheet), so waiting for the nav itself times out — which is this check working, not breaking:
  // it exists to prove the nav is REACHABLE, and「reachable」changed shape. So the assertion
  // changed shape with it, and got stronger: the bar must be visible AND opening it must reveal
  // the nav. Waiting for a nav that is merely present would have been the weaker rewrite.
  const phoneBar = page.locator('.app-bottom-nav__bar')
  if (await phoneBar.isVisible().catch(() => false)) {
    // Opened by keyboard, not by click: in dev the Nuxt DevTools panel floats over the bottom of the
    // viewport and intercepts clicks there (a 30 s timeout on 2026-10-08), and Enter on the <summary>
    // is the keyboard path a reader would use anyway.
    await phoneBar.focus()
    await page.keyboard.press('Enter')
    await page.locator('.app-bottom-nav nav[aria-label="個股頁面"]').waitFor({ state: 'visible', timeout: 90000 })
    // Closed again so the sheet does not sit over the content axe is about to scan — the bar itself
    // is part of the page either way.
    await phoneBar.focus()
    await page.keyboard.press('Enter')
    await page.locator('.app-bottom-nav__details[open]').waitFor({ state: 'detached', timeout: 10000 })
  } else {
    await page.locator('nav[aria-label="個股頁面"]:visible').waitFor({ state: 'visible', timeout: 90000 })
  }
  await page.waitForTimeout(12000)
  // 頁尾的 SSR 文字與水合後一致（原本只比對 StockPageDigest，它是頁尾的前身）
  const liveFooter = (await page.locator('div.stock-page-footer').count()) ? (await page.locator('div.stock-page-footer').innerText()).replace(/\s+/g, '') : ''
  checks.footerStable = (footerBlocks(ssrHtml)[0] ?? '') === liveFooter

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'best-practice']).analyze()
  // Nuxt DevTools injects its own iframe/label outside every landmark in dev — not this app's markup.
  const unexpected = axe.violations
    .filter(violation => !KNOWN_SHELL_RULES.has(violation.id))
    .map(violation => ({ id: violation.id, nodes: violation.nodes.filter(node => !node.target.some(target => String(target).includes('nuxt-devtools'))) }))
    .filter(violation => violation.nodes.length)
    .map(violation => `${violation.id}×${violation.nodes.length}`)
  checks.axe = unexpected.length === 0
  checks.noPageErrors = pageErrors.length === 0
  // Vue's "Hydration … mismatch" console output — a server/client render disagreement. Fails since 2026-10-21（使用者：「hydration 警告
  // 都不可忽視」）: until then it was only printed as a WARNING because of Element Plus internals left after the 2026-09-19
  // el-empty swap; a site-wide scan that day found none left（check-hydration.mjs, 80 routes）, and the one that was still printing
  // here（目前值圖表的讀取中佔位）was ours.
  checks.noHydrationMessages = hydrationMessages.length === 0
  if (hydrationMessages.length) console.log(`${route || '/'}: hydration ${hydrationMessages[0].replace(/\s+/g, ' ')}`)

  const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name)
  console.log(`${route || '/'}: ${failed.length ? `FAIL ${failed.join(', ')}` : 'ok'}${unexpected.length ? ` axe=${unexpected.join(' ')}` : ''}${pageErrors.length ? ` errors=${pageErrors[0]}` : ''}`)
  if (failed.length) failures.push(route || '/')
  await context.close()
}
// 「計算依據」按下去要到那一期、那一列，亮起來的金額要跟剛才那一筆一樣（2026-12-15）：2026-09-19 起不管按哪一期都落在最新一期，三個月沒有發現。
// 近四季的按第一筆，它一定不是最新一期；年度的是整年的金額，要開「全年」的報表，不是第 4 季單季那一份
for (const route of ['/eps', '/dividend-coverage-ratio'].filter(route => ROUTES.includes(route))) {
  const page = await browser.newPage({ viewport: { width, height: 900 } })
  await page.goto(`${baseUrl}/stock/${symbol}${route}`, { waitUntil: 'networkidle', timeout: 180000 })
  const link = page.locator('.stock-provenance__link').first()
  if (await link.count()) {
    // 同一個項目收成一組的，按鈕上就是季別；單獨一列的，季別是名稱底下的小字
    const [period, value, source] = await link.evaluate((button) => {
      const [name, amount, from] = button.closest('tr').cells
      // 名稱裡寫了哪一年、哪一季的（每股盈餘（2025 年年報，元）、營業現金流（2025 年全年））底下不再寫一次
      const [, year, quarter] = /(\d{4}) 年(?:第 (\d) 季)?/.exec(name.textContent) ?? []
      const period = year ? (quarter ? `${year} Q${quarter}` : `${year} 年`) : (name.querySelector('.seo-table__sub') ?? button).textContent
      return [period, amount.textContent, from.textContent].map(text => text.trim())
    })
    await link.click()
    const row = page.locator('.statement-table__row--highlighted')
    const filed = await row.locator('td').first().textContent({ timeout: 30000 }).catch(() => '')
    const header = await page.locator('.statement-table thead th').nth(1).textContent({ timeout: 5000 }).catch(() => '')
    const [, year, quarter] = /^(\d+) (?:Q(\d)|年)/.exec(period)
    const type = STATEMENT_DEFINITIONS.find(item => source.startsWith(item.label)).key
    const labels = [false, true].filter(cumulative => cumulative || quarter).map(cumulative => statementPeriodLabel(Number(year), Number(quarter ?? 4), type, cumulative))
    const asked = parseFloat(value.replace(/,/g, '').replace('−', '-')) * ({ 兆: 1e12, 億: 1e8, 萬: 1e4 }[/[兆億萬]/.exec(value)?.[0]] ?? 1)
    const found = parseFloat(filed.replace(/,/g, '').replace('−', '-')) * 1000
    // 報表的金額是千元，每股盈餘是元。只申報半年報與年報的公司，下半年那一筆是減出來的，報表上沒有同一個數字
    const landed = labels.includes(header.trim()) && (source.includes('全年減上半年') || [1, 1000].some(unit => Math.abs(found / unit / asked - 1) < 0.001))
    console.log(`${route} 計算依據 ${period} ${value} → ${header.trim()} ${filed.trim()}: ${landed ? 'ok' : 'FAIL'}`)
    if (!landed) failures.push(`${route} 計算依據`)
  }
  await page.close()
}
await browser.close()
// 不在公司目錄的代號（2026-12-11：數據中台說下市、退出興櫃的 8 家）：shortName 退回代號，標題與描述只寫一次代號，不寫成「9999 9999」「9999（9999）」
// （00 開頭會轉到 ETF 頁，所以用 9999）
const missingHtml = await (await fetch(`${baseUrl}/stock/9999`)).text()
const missingTitle = missingHtml.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''
const missingDescription = missingHtml.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ''
const missingOk = missingTitle.startsWith('9999 ') && !/9999[ （]9999/.test(missingTitle + missingDescription)
console.log(`/stock/9999 title: ${missingOk ? 'ok' : `FAIL ${missingTitle} ｜ ${missingDescription}`}`)
if (!missingOk) failures.push('/stock/9999')
console.log(failures.length ? `FAIL: ${failures.join(' ')}` : 'PASS: stock pages')
process.exit(failures.length ? 1 : 0)
