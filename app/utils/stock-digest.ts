import type { MetricCategory, Metric } from '~/composables/screener/useFilterSchema'
import type { MetricsHistoryEntry, MetricsHistoryTimeframe } from '~/composables/stock/useMetricsHistory'
import type { StockSummary } from '~/composables/stock/useStockSummary'
import type { ExDividendNotice } from '~/composables/stock/useExDividendNotices'
// Pure builders behind useStockPageDigest / StockPageFooter.vue (2026-09-19, the stock-page
// a11y/SEO redesign). Everything here runs on BOTH the server (into the HTML crawlers read) and
// the client (hydration), so it must be deterministic from its inputs alone: only toFixed/
// Math.round arithmetic, ISO date strings passed through untouched, no Date/Date.now()/
// toLocaleString anywhere — any of those would make the two renders disagree and Vue would flag a
// hydration text mismatch.
//
// Wording is this app's own compliance register (2.4.3 / 刪形容詞測試): numbers with their neutral
// catalog names, percentile positions stated statistically, nothing evaluative — and never the
// string「資料不足」in this text: a clause with no number is dropped, not printed as a placeholder,
// because a description that says「資料不足」on thousands of pages is thin duplicate text about the
// site's coverage, not information about this stock. (The cards' own visible empty states cover
// the human reader.)

// 'company-health' dropped 2026-09-19 when that page was unpublished (the page file is gone
// since; git history has it) — StockSeriesPage (shared/types/
// stock-series.ts) and the series plan behind it (server/utils/stock-data.ts) keep the wider set
// for the eventual redesign; only the DIGEST TEXT side narrowed.
export type StockDigestPage = 'index' | 'dividend' | 'financial-statements'

export const STOCK_DIGEST_PAGE_TOPIC: Record<StockDigestPage, string> = {
  index: '指標速覽',
  dividend: '配股配息',
  'financial-statements': '財務報表'
}

export const STOCK_DIGEST_DISCLAIMER = '以上數字整理自公開財報與交易所每日資料，不代表本站對此個股之評等或投資建議。'

// The exchange's daily valuation feed — cited whenever the digest quotes the summary card's daily
// PE/PB/殖利率 (those numbers come from GET /stocks/:symbol, not from any metrics-history group).
const DAILY_VALUATION_SOURCE_METRIC = 'exchangePeRatio'

export interface StockDigestGroupResult {
  timeframe: MetricsHistoryTimeframe
  entries: MetricsHistoryEntry[]
}

export interface StockDigestFact {
  code: string
  // Display category（市場評價／股東回饋／…）via METRIC_CATEGORY_KEY_TO_DISPLAY.
  category: string
  // Catalog display name（EPS／負債比率／連續配息年數…）.
  label: string
  // 近四季 / 單季 / null for annual and daily figures whose name already carries its period.
  periodLabel: string | null
  value: number
  unit: string | null
  // "86.27 元" / "34.78%" / "7 年"
  valueText: string
  // "近四季 EPS 86.27 元" / "單季負債比率 30.94%" / "連續配息年數 7 年"
  text: string
  fiscalYear: number
  fiscalQuarter: number | null
  timeframe: MetricsHistoryTimeframe
  knowledgeDate: string | null
  knowledgeDateIsFallback: boolean
}

export interface StockDigestPercentile {
  code: 'peRatioExchangeBasis' | 'pbRatio'
  label: string
  current: number
  percentile: number
  windowLabel: string
  bandLabel: string
  // "本益比 27.65 倍，位於近5年第85百分位（最高20%區間）"
  text: string
}

export interface StockPageDigest {
  page: StockDigestPage
  lead: string
  facts: StockDigestFact[]
  percentiles: StockDigestPercentile[]
  latestPeriod: { fiscalYear: number; fiscalQuarter: number | null; label: string } | null
  // Latest REAL disclosure date among the facts (knowledgeDateIsFallback === false only).
  latestKnowledgeDate: string | null
  valuationTradeDate: string | null
  sources: string[]
}

export interface StockDigestInput {
  page: StockDigestPage
  categories: MetricCategory[]
  // Every "latest period" group the page plan fetched (limit 1), keyed by group name.
  latest: Record<string, StockDigestGroupResult>
  peHistory: MetricsHistoryEntry[] | null
  pbHistory: MetricsHistoryEntry[] | null
  summary: StockSummary | null
  // 河流圖的最後一點，頁面上的本益比就是它（2026-12-28）：報價裡自算的那支是另一種算法，說明會跟頁面兩個數字
  peRatio: number | null
  nextExDividend: ExDividendNotice | null
}

export function findMetricInSchema(categories: MetricCategory[], code: string): { category: MetricCategory; metric: Metric } | null {
  for (const category of categories) {
    const metric = category.metrics.find(candidate => candidate.key === code)
    if (metric) return { category, metric }
  }
  return null
}

// The de-duplicated data sources behind a SET of metricCodes, in first-seen order — for a page
// built on several metrics at once（/margins, /solvency）, which the single-metric template's own
//「資料來源：…」line in its 是什麼 section can't serve.
//
// Added 2026-09-21 after measuring that those two pages cited NO source at all（「資料摘要與來源
// 很突兀 要強化SEO有別的方式嗎？」started as a question about a different block and turned up this
// gap）. Source attribution is not an SEO device and must not be lost when that block goes: it is
// how a finance page says where its numbers came from. This is the better form of it anyway —
// per-metric strings from the catalog（「公開發行公司資產負債表（XBRL）」）rather than one generic
// list, and never a frontend copy of them.
export function collectMetricSources(categories: MetricCategory[], codes: readonly string[]): string[] {
  const seen = new Set<string>()
  for (const code of codes) {
    for (const source of findMetricInSchema(categories, code)?.metric.sources ?? []) seen.add(source)
  }
  return [...seen]
}

// Integers stay integers（7 年、8 分）, everything else gets two decimals, 元 up to four like the
// dividend tables（2026-12-16，dividendAmount）; unit strings are the catalog's literal suffixes
//（%／元／倍／分／年）; no unit is null.
export function formatDigestValue(value: number, unit: string | null | undefined): string {
  const rounded = Number(value.toFixed(unit === '元' ? 4 : 2))
  const number = minusSign(Number.isInteger(rounded) ? String(rounded) : dividendAmount(rounded))
  if (!unit) return number
  if (unit === '%') return `${number}%`
  return `${number} ${unit}`
}

// A space between the period word and a Latin-lettered name（近四季 EPS）, none before a Chinese
// one（單季負債比率）— the same spacing the visible cards use.
function joinPeriodAndLabel(periodLabel: string | null, label: string): string {
  if (!periodLabel) return label
  return /^[A-Za-z0-9]/.test(label) ? `${periodLabel} ${label}` : `${periodLabel}${label}`
}

// GET /metrics 的 category `key`（型錄穩定的內部代碼）→ 本站的分類名稱（2026-09-10）。後端的 name 有時跟本站用詞不同
//（股東政策→股東回饋、營運效率→營運周轉），所以鍵用 key 不用 name；這裡沒有的分類不放進摘要。原本在 guru-badges.ts，
// 2026-12-05 大師徽章那一頁淘汰時搬來這裡，摘要是唯一還在用的
const METRIC_CATEGORY_KEY_TO_DISPLAY: Record<string, string> = {
  valuation: '市場評價',
  dividend: '股東回饋',
  resilience: '安全韌性',
  quality: '獲利品質',
  profitability: '獲利能力',
  efficiency: '營運周轉',
  growth: '成長動能',
  // 2026-12-22 數據中台的型錄重組：Beta、波動度、潰瘍從市場評價搬來，沒列進來就會從摘要消失
  priceAction: '股價與技術'
}

function latestEntry(entries: MetricsHistoryEntry[]): MetricsHistoryEntry | null {
  let latest: MetricsHistoryEntry | null = null
  for (const entry of entries) {
    if (!latest || entry.fiscalYear > latest.fiscalYear || (entry.fiscalYear === latest.fiscalYear && (entry.fiscalQuarter ?? 0) > (latest.fiscalQuarter ?? 0))) latest = entry
  }
  return latest
}

function buildFacts(input: StockDigestInput): StockDigestFact[] {
  const facts: StockDigestFact[] = []
  const seen = new Set<string>()
  for (const group of Object.values(input.latest)) {
    const entry = latestEntry(group.entries)
    if (!entry) continue
    for (const [code, point] of Object.entries(entry.values)) {
      if (seen.has(code)) continue
      if (!point || point.value === null || point.nullReason) continue
      const located = findMetricInSchema(input.categories, code)
      if (!located) continue
      const category = METRIC_CATEGORY_KEY_TO_DISPLAY[located.category.key]
      if (!category) continue
      seen.add(code)
      const label = metricDisplayName(located.metric)
      // 年度不加期別字（摘要句裡的年度數字自己帶年份）
      const periodLabel = group.timeframe === 'FY' ? null : timeframeLabel(group.timeframe)
      const valueText = `${formatDigestValue(point.value, located.metric.unit)}${point.isLowerBound ? '以上' : ''}`
      facts.push({
        code,
        category,
        label,
        periodLabel,
        value: point.value,
        unit: located.metric.unit ?? null,
        valueText,
        text: `${joinPeriodAndLabel(periodLabel, label)} ${valueText}`,
        fiscalYear: entry.fiscalYear,
        fiscalQuarter: entry.fiscalQuarter,
        timeframe: group.timeframe,
        knowledgeDate: point.knowledgeDate ?? null,
        knowledgeDateIsFallback: point.knowledgeDateIsFallback
      })
    }
  }
  return facts
}

// Trailing window of the stock's own quarterly ratio history, truncated to the largest whole
// lookback the data can honestly fill（20/12/4 quarters → 近5年/近3年/近1年；近2年 went with the
// site-wide 1／3／5／10 年 on 2026-11-25）. A symbol sitting on the market-wide 2022Q1 data floor
// gets「近3年」, never a padded「近5年」.
const WINDOW_QUARTERS: [number, string][] = [
  [20, '近5年'],
  [12, '近3年'],
  [4, '近1年']
]

function buildPercentile(code: 'peRatioExchangeBasis' | 'pbRatio', label: string, history: MetricsHistoryEntry[] | null, current: number | null | undefined): StockDigestPercentile | null {
  if (!history || current === null || current === undefined) return null
  const values: number[] = []
  for (const entry of history) {
    const point = entry.values[code]
    if (point && point.value !== null) values.push(point.value)
  }
  const window = WINDOW_QUARTERS.find(([quarters]) => values.length >= quarters)
  if (!window) return null
  const stats = computeGaugeStats(values.slice(-window[0]), current)
  if (!stats) return null
  const percentile = Math.round(stats.currentPercentile)
  const bandLabel = gaugeBandLabel(stats)
  return {
    code,
    label,
    current,
    percentile,
    windowLabel: window[1],
    bandLabel,
    text: minusSign(`${label} ${current.toFixed(2)} 倍，位於${window[1]}第${percentile}百分位（${bandLabel}）`)
  }
}

function valuationClause({ summary, peRatio }: StockDigestInput, percentiles: StockDigestPercentile[]): string | null {
  const valuation = summary?.valuation
  if (!valuation) return null
  const parts: string[] = []
  const pe = percentiles.find(item => item.code === 'peRatioExchangeBasis')
  const pb = percentiles.find(item => item.code === 'pbRatio')
  if (peRatio !== null) parts.push(`本益比 ${peRatio.toFixed(2)} 倍${pe ? `（${pe.windowLabel}第${pe.percentile}百分位）` : ''}`)
  if (valuation.pbRatio !== null) parts.push(`股價淨值比 ${valuation.pbRatio.toFixed(2)} 倍${pb ? `（${pb.windowLabel}第${pb.percentile}百分位）` : ''}`)
  if (valuation.dividendYield !== null) {
    const dated = valuation.dividendYieldDate === valuation.tradeDate ? '' : `（${valuation.dividendYieldDate}）`
    parts.push(`${valuation.dividendYield === 0 ? ZERO_YIELD_TEXT : `現金殖利率 ${valuation.dividendYield.toFixed(2)}%`}${dated}`)
  }
  if (!parts.length) return null
  // 負號用「−」（虧損公司的即時本益比在數據中台改成空值之前是負的，搜尋摘要寫成「本益比 -16.12 倍」，2026-12-20）
  return minusSign(`${parts.join('、')}（${valuation.tradeDate}）`)
}

function yieldClause(summary: StockSummary | null): string | null {
  const valuation = summary?.valuation
  if (!valuation || valuation.dividendYield === null) return null
  // 0 不寫成「殖利率 0.00%」，也不寫「不配息」（見 dividend-event.ts 的 ZERO_YIELD_TEXT）
  if (valuation.dividendYield === 0) return `${ZERO_YIELD_TEXT}（${valuation.dividendYieldDate}）`
  return `現金殖利率 ${valuation.dividendYield.toFixed(2)}%（${valuation.dividendYieldDate}）`
}

function exDividendClause(notice: ExDividendNotice | null): string | null {
  if (!notice) return null
  const parts: string[] = []
  // 0 不寫（櫃買預告表沒有現增的列填 0）
  if (notice.cashDividend) parts.push(`現金股利 ${dividendAmount(notice.cashDividend)} 元`)
  if (notice.stockDividendRatio) parts.push(`每張配股 ${sharesPerLotText(notice.stockDividendRatio)} 股`)
  // exType is '息' | '權' | '權息' (useExDividendNotices.ts) → 除息日／除權日／除權息日.
  return `除${notice.exType}日 ${notice.exDate}${parts.length ? `，${parts.join('、')}` : ''}`
}

function buildLead(input: StockDigestInput, facts: StockDigestFact[], percentiles: StockDigestPercentile[]): string {
  const byCode = new Map(facts.map(fact => [fact.code, fact]))
  const list = (codes: string[]) => codes.map(code => byCode.get(code)?.text ?? null).filter((text): text is string => text !== null)
  const sentences: string[] = []
  const push = (items: string[]) => {
    if (items.length) sentences.push(items.join('、'))
  }
  switch (input.page) {
    case 'index': {
      push(list(['eps', 'roe', 'roa']))
      const valuation = valuationClause(input, percentiles)
      if (valuation) sentences.push(valuation)
      break
    }
    case 'dividend': {
      push(list(['dividendPerShare', 'dividendPayoutRatio', 'dividendCoverageRatio', 'shareholderYield']))
      push(list(['consecutiveDividendYears', 'dividendGrowthRate']))
      // The cash chain behind the dividend (the 股息哪裡來 cards on this page since 2026-09-19).
      push(list(['fcfPerShare', 'ocfPerShare', 'eps']))
      const yieldText = yieldClause(input.summary)
      if (yieldText) sentences.push(yieldText)
      const exDividend = exDividendClause(input.nextExDividend)
      if (exDividend) sentences.push(exDividend)
      break
    }
    case 'financial-statements':
      push(list(['revenuePerShare', 'eps', 'ocfPerShare', 'fcfPerShare', 'dividendPerShare', 'bvps']))
      break
  }
  return sentences.length ? `${sentences.join('；')}。` : ''
}

export function buildStockPageDigest(input: StockDigestInput): StockPageDigest | null {
  const facts = buildFacts(input)
  const percentiles = [
    buildPercentile('peRatioExchangeBasis', '本益比', input.peHistory, input.peRatio),
    buildPercentile('pbRatio', '股價淨值比', input.pbHistory, input.summary?.valuation?.pbRatio)
  ].filter((item): item is StockDigestPercentile => item !== null)
  if (!facts.length && !percentiles.length) return null

  let latestPeriod: StockPageDigest['latestPeriod'] = null
  for (const fact of facts) {
    // 年度與 N 年期都是一年一筆（第 4 季），不算進「最新一季」
    if (isAnnualTimeframe(fact.timeframe)) continue
    if (!latestPeriod || fact.fiscalYear > latestPeriod.fiscalYear || (fact.fiscalYear === latestPeriod.fiscalYear && (fact.fiscalQuarter ?? 0) > (latestPeriod.fiscalQuarter ?? 0))) {
      latestPeriod = { fiscalYear: fact.fiscalYear, fiscalQuarter: fact.fiscalQuarter, label: `${fact.fiscalYear} Q${fact.fiscalQuarter}` }
    }
  }
  let latestKnowledgeDate: string | null = null
  for (const fact of facts) {
    if (fact.knowledgeDate && !fact.knowledgeDateIsFallback && (!latestKnowledgeDate || fact.knowledgeDate > latestKnowledgeDate)) latestKnowledgeDate = fact.knowledgeDate
  }
  const lead = buildLead(input, facts, percentiles)
  const usesDailyValuation = !!input.summary?.valuation && (input.page === 'index' || input.page === 'dividend')
  return {
    page: input.page,
    lead,
    facts,
    percentiles,
    latestPeriod,
    latestKnowledgeDate,
    valuationTradeDate: usesDailyValuation ? (input.summary?.valuation?.tradeDate ?? null) : null,
    sources: collectMetricSources(input.categories, [...facts.map(fact => fact.code), ...(usesDailyValuation ? [DAILY_VALUATION_SOURCE_METRIC] : [])])
  }
}

export function buildDigestFreshnessText(digest: StockPageDigest): string | null {
  const parts: string[] = []
  if (digest.latestPeriod) parts.push(`最新財報資料：${digest.latestPeriod.label}${digest.latestKnowledgeDate ? `（財報公告日 ${digest.latestKnowledgeDate}）` : ''}`)
  if (digest.valuationTradeDate) parts.push(`每日估值：${digest.valuationTradeDate}`)
  return parts.length ? parts.join('｜') : null
}

// ≤90 CJK-EQUIVALENT characters, trimmed at a clause boundary（、；，。）rather than mid-number. Was
// 150 until the 2026-09-19 SEO build: the descriptions it produced were truncated in every mobile
// result; the builders now aim for 60–80 and this is the hard ceiling.
const META_DESCRIPTION_MAX = 90
const META_DESCRIPTION_MIN = 60

// Full-width counts 1, everything else 0.5 — the SAME measure scripts/check-hub-pages.mjs and
// check-stock-pages.mjs apply, which is the whole point of this function matching them.
//
// It counted CODE POINTS until 2026-09-22, and that mismatch was a real, twice-observed bug rather
// than a rounding detail: an ASCII-heavy description（dates, figures, ticker codes）hit 90 code
// points while measuring only ~55 by the checks' own rule, so the clamp cut it BELOW the 60-CJK
// floor those checks enforce — the clamp and the check disagreeing about the same sentence.
//
// It was first recorded as a per-metric quirk: hub-slugs.ts's METRIC_PAGE_SLUGS（gone since 2026-12-06 with the old 新手專區）excluded
// live-graham-number with a note saying its description「mixes enough ASCII that the shared
// 90-RAW-CHARACTER clamp truncates it down to 56 CJK-equivalent chars, under that floor」and that
// this was「a gap in the shared /metrics page template affecting this one metric」. It was never
// one metric's problem. It surfaced again on all six 總經特區 pages（every one of which leads with
// a period like 2026-Q2 and a figure like 46,126）, which is what made the shared cause obvious.
// That exclusion can now be revisited — not done here, since it needs its own measurement.
export function cjkWidth(text: string): number {
  let width = 0
  for (const char of text) width += /[　-鿿＀-￯]/.test(char) ? 1 : 0.5
  return width
}

export function clampDescription(text: string, max = META_DESCRIPTION_MAX): string {
  if (cjkWidth(text) <= max) return text
  let width = 0
  let head = ''
  for (const char of text) {
    const next = width + (/[　-鿿＀-￯]/.test(char) ? 1 : 0.5)
    if (next > max) break
    width = next
    head += char
  }
  // 收在完整的一句，除非那樣不到 60 字：收在逗號會留下半句（「數字越低。」，臺企銀的成本收入比，2026-12-26）
  const sentence = head.slice(0, head.lastIndexOf('。') + 1)
  if (cjkWidth(sentence) >= META_DESCRIPTION_MIN) return sentence
  // 頓號最後才用：停在並列的詞中間會剩「跟證交所。」這種半句（每股淨值，2026-12-28）
  const clause = Math.max(head.lastIndexOf('；'), head.lastIndexOf('，'), head.lastIndexOf('。'))
  const cut = cjkWidth(head.slice(0, clause)) >= META_DESCRIPTION_MIN ? clause : Math.max(clause, head.lastIndexOf('、'))
  return `${cut > 20 ? head.slice(0, cut) : head}。`
}

// 描述的開頭「台積電（2330）」。公司目錄裡沒有的代號 shortName 退回代號（useStockDetailSummary），只寫「3659 」，不寫成「3659（3659）」（2026-12-11）
export function stockDescriptionLead(shortName: string, code: string): string {
  return shortName === code ? `${code} ` : `${shortName}（${code}）`
}

export function buildStockMetaDescription(shortName: string, code: string, digest: StockPageDigest | null): string | null {
  if (!digest || !digest.lead) return null
  let text = `${stockDescriptionLead(shortName, code)}${STOCK_DIGEST_PAGE_TOPIC[digest.page]}：${digest.lead}`
  if (digest.latestPeriod && !text.includes(digest.latestPeriod.label)) text += `最新財報資料 ${digest.latestPeriod.label}。`
  return clampDescription(text)
}
