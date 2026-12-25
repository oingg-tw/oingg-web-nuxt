// Dynamic sitemap source for the per-stock pages (2026-09-19) — @nuxtjs/sitemap can only
// auto-discover static routes from app/pages/, so /stock/{code}/… has to be enumerated here.
// Runs in Nitro and reads the cached market directory（getMarketDirectory, the same GET /stocks
// paging the industry pages use）.
//
// A plain defineEventHandler returning `{ loc }` objects: the module's own
// defineSitemapEventHandler is literally an alias of defineEventHandler and asSitemapUrl an
// identity helper (checked in its dist/runtime/server/composables), and neither is typed on the
// server-side `#imports` here (vue-tsc: "has no exported member") — so the plain form is both
// simpler and the one that type-checks.
//
// Per symbol: the sub-pages in INDEXABLE_SUFFIXES below (seven when this started), NOT
// etf/preferred symbols (no page under /stock/ for them). company-health was dropped 2026-09-19
// when that page was unpublished (the page file is gone since; git history has it). The three statement pages
// joined 2026-09-20 when financial-statements.vue's own latest-filing tables split out into their
// own URLs (see balance-sheet.vue's own top comment). Every METRIC_PAGES slug
// (app/pages/stock/[code]/[slug].vue) only for the pilot batch — see
// shared/utils/f-score-pilot.ts. The module is named after /f-score, which was deleted
// 2026-09-28 — the gate itself outlived it and still governs every metric page (the badge
// pages joined METRIC_PAGES on 2026-11-26).
//
// Symbols = getMarketDirectory()'s sectors: four-digit codes with an exchange sector. GET /stocks
// also carries 31 six-digit codes（e.g. 000601 牛牛牛亞, 000646 大昌證券 — public-but-unlisted
// companies）that have no quote at all, so their /stock/ page is the「找不到這檔股票」soft-404 with
// `noindex` (checked on the production build 2026-09-19). Listing a noindex page in a sitemap is a
// contradiction Search Console reports. Same for the four-digit codes 業務中台 files under a
// non-industry sector（sectorCode null — 07/91/98/XX）: scripts/check-click-depth.mjs sampled 25 of
// them on 2026-09-19 and every one was that soft-404.
// /margins（財報三率）and /solvency（償債能力比率）joined 2026-09-21 unconditionally rather than
// behind the pilot gate below: each is ONE new suffix for every symbol (~2,600 URLs), the same
// footprint the three statement pages each added on 2026-09-20, not a per-symbol × per-metric
// family. Financials render both with no numbers（no comparable 營業收入 line on one, no
// 流動／非流動 split on the other）and self-noindex, the same soft-404-ish condition several of
// these suffixes already have per symbol.
// /profile（基本資料）joined 2026-11-08 the same way: one suffix per symbol, every listed company has one.
// /holders（持有人結構）joined 2026-11-12: 集保 covers every listed company; one with no record is noindex on its page.
// /announcements（重大訊息）joined 2026-11-21 the same way: listed and 上櫃 companies announce something most months; none yet is noindex.
// /non-operating-composition（業外損益組成）joined 2026-11-22 like the other composition pages.
// /receivables-aging（應收帳款帳齡）joined 2026-11-22: 2,161 companies file the note; 金融保險業 has none and is noindex.
// /guarantees（背書保證與資金貸與）and /investments（轉投資）joined 2026-11-23: every company with a quarterly report has the notes' period;
// one whose notes list nothing is noindex on its page, and /guarantees is noindex for 金融保險業.
// /margin-trading（信用交易）joined 2026-11-24: most listed companies are on the margin list; one with no record (興櫃, or taken off the list) is noindex.
// /institutional-trades（三大法人）is not listed: only 上櫃 has a source, and every 上市 page is noindex.
// /six-dimensions（六面向）joined 2026-11-27 once 數據中台's first values were in: its population is the listed and OTC common stocks, the same
// 1,987 companies this file lists (興櫃 is already left out below); a company with no value yet is noindex on its page.
// /cyclicality（景氣循環度）joined 2026-11-28: the same population; about four in five have a score (1,566 of 1,987 on 數據中台's v4), and the rest
// (金融保險業、建材營造業、異業合併格式, or fewer than 8 years of reports) are noindex on their page.
// /ulcer-index（潰瘍指數）joined 2026-12-05: a price statistic, so every company with a year of closing prices has a value; a newly listed one
// is noindex on its page until it has one.
// /moving-averages（均線）joined with it the same way on 2026-12-23, /technical-indicators（技術指標）on 2026-12-25.
// /52-week-high（距 52 週高點）joined 2026-12-22: a price statistic like /ulcer-index; one listed less than a year has no value and is noindex.
// /audit-and-funds（查核與資金）joined 2026-12-22: every company with a report has an auditor's opinion; one with neither that nor a balance sheet is noindex.
// /volume（成交量）joined 2026-12-23: every company with a daily quote has one.
const INDEXABLE_SUFFIXES = ['', '/profile', '/audit-and-funds', '/six-dimensions', '/cyclicality', '/ulcer-index', '/52-week-high', '/moving-averages', '/technical-indicators', '/volume', '/holders', '/insider-transfers', '/announcements', '/dividend', '/dividend-fill', '/monthly-revenue', '/monthly-revenue-growth', '/margins', '/solvency', '/cash-cycle', '/receivables-aging', '/guarantees', '/investments', '/margin-trading', '/equity-source', '/equity-composition', '/cash-flow-composition', '/non-operating-composition', '/current-asset-composition', '/non-current-asset-composition', '/intangible-assets', '/debt-composition', '/financial-statements', '/balance-sheet', '/income-statement', '/cash-flow-statement']

// The METRIC_PAGES entries that are indexable RIGHT NOW. A metric page self-noindexes when its
// catalog `description` is null (StockMetricDetailPage.vue's own `noindex` computed), and listing
// a noindex URL in a sitemap is the contradiction Search Console reports — the same rule that held
// this whole family out of the sitemap for a few hours on 2026-09-20 while `eps` had no copy yet.
// That all-or-nothing hold was workable while the family was small and its copy landed together;
// it stopped being so on 2026-09-21, when `operating-margin` shipped as one entry without copy
// alongside four that had it (see METRIC_PAGES' own comment on that entry) — holding the family
// out would have cost four good page families to protect one. Its copy landed hours later and it
// rejoined by itself, 0 → 176 URLs, which is the whole point of the mechanism: every entry can
// now ship the moment its DATA is real, ahead of its prose, without anyone tracking the gap.
// Derived from the live catalog rather than kept as a hand-maintained
// exclusion list: an entry starts being listed the moment 數據中台 writes its text, and stops
// if one is ever cleared, with no edit here or in hub-slugs.ts to remember. The catalog call is
// the shared cached one, so this costs at most one 業務中台 request per sitemap build.
//
// Falls OPEN (lists everything) if that call fails, deliberately: the worse of the two failure
// modes is a whole page family silently vanishing from the sitemap over a transient outage, not
// one noindex URL briefly appearing in it.
async function indexableMetricPages(): Promise<{ slug: string }[]> {
  // 試點公司（代碼 1600 以下）沒有金融股：銀行專屬的頁（bankOnly 或代碼 bank 開頭，同指標總覽的判斷）對它們一律 noindex。
  // 只看 bankOnly 會漏掉每股淨收益：它沒有標 bankOnly，型錄說明一補上就會整排列進來（2026-12-10）
  const bankOnly = new Set(APPLICABILITY_PROBES.filter(probe => probe.bankOnly).map(probe => probe.slug))
  try {
    const catalog = await getMetricsCatalog() as unknown as { categories: (MoreCatalogCategory & { metrics: (MoreCatalogCategory['metrics'][number] & { description: string | null })[] })[] }
    const described = new Set(catalog.categories.flatMap(category => category.metrics).filter(metric => metric.description).map(metric => metric.key))
    const listed = METRIC_PAGES.filter(page => described.has(page.metricCode) && !bankOnly.has(page.slug))
    // 照型錄自動開的頁（2026-12-25 起指標總覽的 HTML 裡有連結）：金融業專用的不列，同上
    return [...listed, ...moreMetricsOf(catalog.categories).filter(metric => described.has(metric.field.split('.')[0]!) && metric.group !== '金融業專用' && !metric.slug.startsWith('bank'))]
  } catch (error) {
    logPartialFailure(error)
    return METRIC_PAGES.filter(page => !bankOnly.has(page.slug))
  }
}

export default defineEventHandler(async () => {
  // 興櫃排除（2026-09-26）。同一天把興櫃從 /industry 的公司表拿掉之後，check-click-depth 立刻
  // FAIL：359 個 sitemap 裡的個股頁在三次點擊內到不了——/industry 是它們唯一的爬取路徑。sitemap 說
  // 「請收錄這些」而站上沒有任何連結指過去，是自相矛盾，而且那正是 Search Console 會回報的那種矛盾。
  //
  // 兩條路只能選一條：補一個爬得到的入口，或一起下架。使用者選後者——不給讀者看、也不請 Google 收錄，
  // 兩邊一致。路由沒有動，有連結還是進得去，只是不主動宣傳，跟指標歷史／ETF 專區走的是同一條
  // 「可達但不宣傳」拆法。實測 directory 裡 363 家興櫃，對得上那 359。
  //
  // 附帶的理由：興櫃公司的財報本來就稀（8069 元太的營運周轉只有 3/10 期），搜尋者點進來也看不到多少。
  const symbols = (await getMarketDirectory()).sectors.flatMap(sector => sector.companies).filter(company => !company.isEmerging).map(company => company.symbol)
  const metricPages = await indexableMetricPages()
  const urls: { loc: string }[] = []
  for (const symbol of symbols) {
    for (const suffix of INDEXABLE_SUFFIXES) urls.push({ loc: `/stock/${symbol}${suffix}` })
    // METRIC_PAGES (the 指標專頁 family) sits behind the pilot gate: this
    // is a per-symbol × per-metric page family that could add thousands of URLs at once, and
    // 2026-09-19's call was to watch how the first batch indexes before widening. It was held out
    // entirely for a few hours on 2026-09-20 while `eps` still had a null `description` — those
    // pages self-noindex without one (StockMetricDetailPage's own computed), and a noindex URL in
    // a sitemap is the contradiction Search Console reports. analysis-ts filled that copy in
    // 9153f246, so they are indexable now — and that all-or-nothing hold became the per-entry
    // filter above (indexableMetricPages()) on 2026-09-21, which is what `metricPages` is here.
    if (isFScorePilotSymbol(symbol)) for (const metricPage of metricPages) urls.push({ loc: `/stock/${symbol}/${metricPage.slug}` })
  }
  return urls
})
