import { createHash } from 'node:crypto'
import type { AbsentPeriod, MetricsHistoryEntry, MetricsHistorySeries, MetricsHistoryTimeframe } from '#shared/types/metrics-history'
import type { FinancialStatementHistoryResponse, FinancialStatementResponse, StatementType } from '#shared/types/financial-statement'
import type { StockBookValueBreakdownResponse } from '#shared/types/stock-equity-composition'
import type { DividendFillEvent, DividendHistoryResponse } from '#shared/types/dividend-history'
import type { StockSeriesPage, StockSeriesResponse } from '#shared/types/stock-series'
import type { MetricProvenanceResponse } from '#shared/types/metric-provenance'
import type { RiverCellsByTimeframe, RiverLatest, RiverLatestByTimeframe, RiverMissing } from '#shared/types/stock-metric-page'
import type { RiverKind, RiverTimeframe } from '#shared/utils/metric-pages'
import type { ReitDailyPrice } from '#shared/utils/reit-nav'

// Per-symbol 業務中台 data behind the /stock/:code pages, each wrapped in Nitro's
// defineCachedFunction (2026-09-19, the SEO build). Why a server cache layer instead of the
// browser-side composables fetching 業務中台 directly: a crawler renders every one of ~2,650
// symbols × 6 pages cold, and each render used to fan out 7–13 uncached upstream calls — about
// 25 pages a minute already exhausted 業務中台's 300 req/60s limit, and the render that hit the
// limit got indexed as the thin version. With these, a warm page costs the upstream 0–3 calls.
//
// Rules shared by every function here:
// - businessFetch throws on failure → nothing is cached for that key; an existing stale entry is
//   served (swr) while the refresh fails in the background, so a 業務中台 outage degrades to stale
//   pages rather than empty ones.
// - `name` is set explicitly on each（Nitro's default key would collide across anonymous
//   functions）; bump a name（-v2）when a function's return shape changes, since a dev cache
//   entry outlives the code that wrote it until its maxAge passes.
// - TTLs: fundamentals change once a quarter（6–12h is plenty）; profile/peer data once a day;
//   nothing here is a live quote — the summary card's daily price is still fetched by the page.

const TTL_FUNDAMENTALS = 6 * HOUR
const TTL_STATEMENTS = 12 * HOUR
const TTL_STATIC = 24 * HOUR

interface MetricsHistoryResponse {
  total: number
  entries: MetricsHistoryEntry[]
  absentPeriods?: AbsentPeriod[]
}

// 個股頁面 SSR 要抓幾期歷史。五個路由各寫一次 `const HISTORY_LIMIT = 20`，2026-10-02 收成一份。
//
// 20 期的理由寫在 metric.get.ts 的檔頭（簡述：近 5 年的季資料，想看近 8 年的讀者可以用圖表自己的
// 選擇器，那是一次 client 端查詢、在這一頁的 SSR 深度之外）。那段理由跟著這個常數一起讀。
//
// 名字帶 STOCK_ 前綴是刻意的：server/utils 的 export 在整個 Nitro 端自動匯入，叫 HISTORY_LIMIT
// 這種通名遲早會被某個檔案的同名區域變數靜默遮蔽。
export const STOCK_HISTORY_LIMIT = 20

// 拿伺服器這份資料切近N年的圖（杜邦、財報三率、償債能力）要抓到 8 年：圖表右上的近N年最長是 8 年（2026-10-15「1 年 2年 3年 5年 8年」），
// 只抓 20 期的話這幾張圖的長窗口永遠是灰的（2026-11-19，使用者：「要讓每個選項預設都有12358年喔」「底層用季計算也是同樣道理」）。
// 表格照舊只列 5 年：頁面截在 HISTORY_TABLE_PERIODS（app/utils/metric-history-points.ts）
// 40 期（10 年）而不是剛好 8 年的 32 期（2026-11-23，使用者：「1615 EPS 從 2016開始 但是杜邦分析只從 2018開始?」）：指標頁的圖自己抓 40 期，
// 這幾頁也抓 40 期，每一頁的圖都從同一年開始；近10年（2026-11-25 起，剛好 40 季）是最長的選項，更早的用自訂區間看
export const STOCK_CHART_HISTORY_LIMIT = 40

// metrics-history 一次最多 10 支（業務中台）。超過的（業外損益組成的母項＋12 項，2026-11-22）分批同時打、依期別合併，存成同一份快取：
// 母項與成分還是同一個快取世代，組成的恆等式不會因為兩份快取一新一舊而假性失敗（metric.get.ts 的註解）
const METRICS_HISTORY_MAX_CODES = 10

export const cachedMetricsHistory = defineCachedFunction(
  async (symbol: string, timeframe: MetricsHistoryTimeframe, codes: string[], limit: number): Promise<MetricsHistorySeries> => {
    const chunks = Array.from({ length: Math.ceil(codes.length / METRICS_HISTORY_MAX_CODES) }, (_, index) => codes.slice(index * METRICS_HISTORY_MAX_CODES, (index + 1) * METRICS_HISTORY_MAX_CODES))
    const responses = await Promise.all(chunks.map(chunk => businessFetch<MetricsHistoryResponse>(`/stocks/${symbol}/metrics-history`, {
      // 查詢參數 timeframe（2026-10-10 起；原本是 basis，見 useMetricsHistory.ts）
      query: { metricCodes: chunk.join(','), timeframe, limit }
    })))
    const byPeriod = new Map<string, MetricsHistoryEntry>()
    responses.forEach((response, index) => {
      for (const entry of withPeriodFacts(response.entries, chunks[index]!, response.absentPeriods)) {
        const key = `${entry.fiscalYear}-${entry.fiscalQuarter}`
        const existing = byPeriod.get(key)
        if (existing) Object.assign(existing.values, entry.values)
        else byPeriod.set(key, entry)
      }
    })
    const entries = [...byPeriod.values()].sort((a, b) => a.fiscalYear - b.fiscalYear || (a.fiscalQuarter ?? 0) - (b.fiscalQuarter ?? 0))
    return { timeframe, codes, limit, entries, total: Math.max(...responses.map(response => response.total)) }
  },
  {
    name: 'stock-metrics-history',
    // unstorage 的 fs driver 把 key 當路徑用，`:` 變成目錄分隔，所以 codes 那一段就是檔名。
    // 八支每股費用指標 join 起來是 266 字元、整條路徑 375——**超過 Windows 的 MAX_PATH 260**，
    // 寫入永遠 ENOENT，於是這一支快取在 Windows 上從來沒成功過，每次請求都重打 業務中台
    // （2026-10-02 量到：dev log 持續噴 `[cache] Cache write error`，路徑 375 字元）。
    //
    // 短 key 刻意維持原樣：我們常手動刪特定快取鍵，可讀的檔名有實際價值（見
    // nitro-cache-invisible-dotfile 那次）。只有超長的才換成雜湊。門檻用路徑預算推導：
    // repo 根 39＋`.nuxt/cache/nitro/functions/` 29＋`stock-metrics-history/` 22＋
    // `symbol/timeframe/limit/` 約 13＋`.json` 5 ＝ 108，剩 152 給檔名，取 100 留餘裕。
    getKey: (symbol, timeframe, codes, limit) => {
      const joined = codes.join(',')
      const name = joined.length <= 100 ? joined : createHash('sha1').update(joined).digest('hex').slice(0, 16)
      return `${symbol}:${timeframe}:${limit}:${name}`
    },
    ...swrCache(TTL_FUNDAMENTALS, TTL_STATIC)
  }
)

// 指標總覽不列的頁（notApplicableSlugs，shared/utils/metric-pages.ts）。每個期別讀最近 4 期（最新一期還沒申報時往前看）；景氣循環度另讀
// 它自己的明細：金融保險業、建材營造業與異業合併格式是 not_applicable_industry，興櫃不在比較範圍（404）。讀不到就丟，頁面照舊全列
export const cachedNotApplicable = defineCachedFunction(
  async (symbol: string): Promise<string[]> => {
    const timeframes = [...new Set(APPLICABILITY_PROBES.map(probe => probe.timeframe))]
    const series = new Map(await Promise.all(timeframes.map(async (timeframe) => {
      const codes = [...new Set(APPLICABILITY_PROBES.filter(probe => probe.timeframe === timeframe).flatMap(probe => probe.codes))]
      return [timeframe, (await cachedMetricsHistory(symbol, timeframe, codes, 4)).entries] as const
    })))
    const cyclicality = await businessFetch<{ nullReason: string | null }>(`/stocks/${symbol}/cyclicality-breakdown`)
      .catch((error: { statusCode?: number }) => {
        if (error?.statusCode === 404) return { nullReason: 'not_applicable_industry' }
        logPartialFailure(error)
        return null
      })
    return [
      ...notApplicableSlugs(APPLICABILITY_PROBES, timeframe => series.get(timeframe) ?? []),
      ...(cyclicality?.nullReason === 'not_applicable_industry' ? ['cyclicality'] : [])
    ]
  },
  // v2（2026-12-22）：加了個股輪廓組成指標的頁，舊的清單裡沒有它們，金融業會列出不適用的市值研發支出比、營業利益率波動。探測的頁變了就升版；v3（12-23）：加財報綜合分數五支
  { name: 'stock-not-applicable-v3', getKey: (symbol: string) => symbol, ...swrCache(TTL_FUNDAMENTALS, TTL_STATIC) }
)

// 指標總覽每一類最後的「其他指標」（2026-12-25）：照型錄自動開的一百多頁裡，這家公司有的那些。/screener/values 一趟問完（約 1.4 秒），不逐支讀歷史
export const cachedMoreMetrics = defineCachedFunction(
  async (symbol: string): Promise<MoreMetricGroup[]> => {
    const metrics = moreMetricsOf((await getMetricsCatalog()).categories as MoreCatalogCategory[])
    const response = await businessFetch<{ entries: { values: Parameters<typeof moreMetricGroups>[1] }[] }>('/screener/values', {
      method: 'POST',
      body: { symbols: [symbol], columns: metrics.map(({ field }) => ({ field })) }
    })
    return moreMetricGroups(metrics, response.entries[0]?.values ?? {})
  },
  { name: 'stock-more-metrics', getKey: (symbol: string) => symbol, ...swrCache(TTL_FUNDAMENTALS, TTL_STATIC) }
)

// 產業專屬卡片（2026-11-29，/stock/{code}/metrics 最上面）：數據中台的卡片端點（經業務中台；建材營造只給產業 14、金融只給產業 17，
// 其他 404）加上型錄指標各自的最新一期，一次讀好。404 是不是那個產業，回 null；其他錯照丟，交給頁面（讀不到就不畫）
interface LatestMetric { value: number | null, nullReason: string | null, period: string | null, bankNames?: string[] }
type SectorCard = { profile: unknown, metrics: Record<string, LatestMetric> } | null

async function sectorCard(symbol: string, path: 'construction-profile' | 'financial-profile', fields: Record<string, readonly string[]>): Promise<SectorCard> {
  const profile = await businessFetch<unknown>(`/stocks/${symbol}/${path}`)
    .catch((error: { statusCode?: number }) => { if (error?.statusCode === 404) return null; throw error })
  if (!profile) return null
  const metrics: Record<string, LatestMetric> = {}
  await Promise.all(Object.entries(fields).map(async ([timeframe, codes]) => {
    const { entries } = await cachedMetricsHistory(symbol, timeframe as MetricsHistoryTimeframe, [...codes], 4)
    for (const code of codes) {
      // 往前找到這一支有值的最新一期（集團資本適足率只有第二、第四季）
      const entry = [...entries].reverse().find(item => item.values[code])
      const cell = entry?.values[code] ?? null
      const bankNames = (cell as { bankNames?: string[] } | null)?.bankNames
      metrics[code] = { value: cell?.value ?? null, nullReason: cell?.nullReason ?? null, period: entry?.fiscalQuarter ? `${entry.fiscalYear} Q${entry.fiscalQuarter}` : null, ...(bankNames ? { bankNames } : {}) }
    }
  }))
  return { profile, metrics }
}

export const cachedConstructionCard = defineCachedFunction(
  (symbol: string): Promise<SectorCard> => sectorCard(symbol, 'construction-profile', CONSTRUCTION_METRIC_FIELDS),
  { name: 'stock-construction-card', getKey: (symbol: string) => symbol, ...swrCache(TTL_FUNDAMENTALS, TTL_STATIC) }
)

export const cachedFinancialCard = defineCachedFunction(
  (symbol: string): Promise<SectorCard> => sectorCard(symbol, 'financial-profile', FINANCIAL_METRIC_FIELDS),
  { name: 'stock-financial-card', getKey: (symbol: string) => symbol, ...swrCache(TTL_FUNDAMENTALS, TTL_STATIC) }
)

// 河流圖的最後一點（2026-11-01，使用者選「摘要用圖的最新一點」）：指標頁的答句跟圖同一個數字。只要 current，抓 1 年最省；
// current 是最新交易日的「股價 ÷ 每股基數」，跟回溯幾年無關。股價每天變，快取 15 分鐘（同 /api/cached 的 quote）；頁面載入後圖自己的
// 那份到了會蓋過這一份（StockMetricDetailPage 的 riverLive），所以盤後這 15 分鐘的落差只在伺服器畫的那一瞬間
export const cachedRiverLatest = defineCachedFunction(
  async (symbol: string, kind: RiverKind, timeframe: RiverTimeframe): Promise<RiverLatest | RiverMissing> => {
    const response = await businessFetch<{ baseLabel: string, nullReason?: string | null, current: { tradeDate: string, close: number | null, base: number | null, ratio: number | null, nullReason?: string | null } | null }>(
      `/stocks/${symbol}/valuation-river`,
      { query: { ratio: kind, lookbackYears: 1, timeframe } }
    )
    const current = response.current
    // 底數 ≤ 0（近四季虧損）那天沒有比值：沒有這一點，答句退回原本的寫法；原因（數據中台 59cb36c）給指標速覽的表格寫「無法計算」。current 整個是 null 時看頂層
    // current.close：2026-11-16 詞彙檢核 X2 前叫 price
    if (!current || current.ratio === null || current.close === null || current.base === null) return { nullReason: current?.nullReason ?? response.nullReason ?? null }
    return { tradeDate: current.tradeDate, price: current.close, base: current.base, ratio: current.ratio, baseLabel: response.baseLabel }
  },
  // -v2：2026-11-12 沒有比值時從 null 改成帶原因的 { nullReason }
  { name: 'stock-river-latest-v2', getKey: (symbol, kind, timeframe) => `${symbol}:${kind}:${timeframe}`, ...swrCache(15 * 60, HOUR) }
)
// 一頁要的每一種期別（淨值比兩種）。withReasons：沒有比值的期別也放，帶原因（指標速覽的表格）；預設只放有比值的（指標頁的答句）
export async function riverLatestOf(symbol: string, kind: RiverKind | undefined): Promise<RiverLatestByTimeframe | null>
export async function riverLatestOf(symbol: string, kind: RiverKind | undefined, withReasons: true): Promise<RiverCellsByTimeframe | null>
export async function riverLatestOf(symbol: string, kind: RiverKind | undefined, withReasons = false): Promise<RiverCellsByTimeframe | null> {
  if (!kind) return null
  const pairs = await Promise.all(RIVER_TIMEFRAMES[kind].map(async timeframe => [timeframe, await settle(cachedRiverLatest(symbol, kind, timeframe))] as const))
  return Object.fromEntries(pairs.filter(([, latest]) => latest && (withReasons || 'ratio' in latest)))
}

export const cachedDividendHistory = defineCachedFunction(
  (symbol: string) => businessFetch<DividendHistoryResponse>(`/stocks/${symbol}/dividend-history`),
  { name: 'stock-dividend-history', getKey: symbol => symbol, ...swrCache(TTL_STATEMENTS, TTL_STATIC) }
)

// GET /stocks/:symbol/daily-price-history — raw daily closes, ascending.
//
// Lives here rather than beside its caller because a second page now needs the same read: the
// 月營收 route has its own `cachedMonthlyPrices`, but that one caches the REDUCED monthly means it
// needs（60 points）, which is a different shape and a different cache entry. This one keeps the
// raw series, which is what 填息 has to walk day by day.
//
// 2000 rows is the endpoint's own cap and reaches back about six years（measured 2026-09-24:
// 2330 returned 1,433 rows starting 2020-11-02）. Dividend history goes back further（2018）, so
// the earliest ex-dates have no price to compare against — computeDividendFills says so per row
// rather than leaving a blank.
export const DAILY_PRICE_ROWS = 2000

// 整天沒成交的交易日也有一列，close 是 null：填息跳過它，ETF 的每月日均成交要把它算進交易日數（2027-01-01）。volume 是股數
type DailyPrice = ReitDailyPrice
type DailyClose = DailyPrice & { close: number }

export const cachedDailyPrices = defineCachedFunction(
  async (symbol: string): Promise<DailyPrice[]> => {
    const response = await businessFetch<{ entries: DailyPrice[] }>(`/stocks/${symbol}/daily-price-history`, { query: { limit: DAILY_PRICE_ROWS } })
    return [...(response.entries ?? [])].sort((a, b) => a.tradeDate.localeCompare(b.tradeDate))
  },
  { name: 'stock-daily-prices', getKey: symbol => symbol, ...swrCache(TTL_FUNDAMENTALS, TTL_STATIC) }
)

// 填息 per cash-dividend event — see DividendFillEvent for what is compared and why.
//
// Two cases it refuses to compute rather than guessing, both surfaced to the reader as a stated
// reason instead of an empty cell:
//
//   * an event that ALSO paid 股票股利: the reference price adjusts for the share ratio as well,
//     so comparing the plain close against the pre-ex close would report a fill that the holder
//     never got. 2330 never does this, but plenty of companies do.
//   * an ex-date before the daily series starts.
//
// Trading days, not calendar days: 「30 天」on a calendar spans a different number of sessions
// depending on where the new year falls, and the reader is counting sessions whether they say so
// or not. The ex-date itself is day 1, as in 數據中台's 填權息天數 (exDividendFillDays:「除權息當天收盤就回到算 1 天」): this page counted
// it as day 0 until 2026-12-21, so 中華電's 2026-07-09 fill read 11 here and 12 in the screener.
export function computeDividendFills(history: DividendHistoryResponse | null, prices: DailyPrice[]): DividendFillEvent[] {
  const daily = prices.filter((day): day is DailyClose => isRealClose(day))
  if (!history?.entries?.length || !daily.length) return []
  const firstDate = daily[0]!.tradeDate

  const fills: DividendFillEvent[] = []
  for (const entry of history.entries) {
    for (const event of entry.events ?? []) {
      const exDate = event.exDividendDate
      const cash = event.cashDividend
      if (!exDate || cash === null || cash <= 0) continue

      const base: DividendFillEvent = {
        exDividendDate: exDate,
        cashDividend: cash,
        preExClose: null,
        filledDate: null,
        tradingDays: null,
        unavailableReason: null
      }

      if (event.stockDividend !== null && event.stockDividend > 0) {
        fills.push({ ...base, unavailableReason: 'stock-dividend' })
        continue
      }
      if (exDate < firstDate) {
        fills.push({ ...base, unavailableReason: 'before-price-history' })
        continue
      }

      // First session on or after the ex-date. `findIndex` rather than an exact match: a symbol
      // suspended on its own ex-date would otherwise drop out of the table entirely.
      const exIndex = daily.findIndex(row => row.tradeDate >= exDate)
      if (exIndex <= 0) {
        fills.push({ ...base, unavailableReason: 'before-price-history' })
        continue
      }
      const preExClose = daily[exIndex - 1]!.close

      let filledDate: string | null = null
      let tradingDays: number | null = null
      let broken = false
      for (let i = exIndex; i < daily.length; i += 1) {
        if (daily[i]!.close >= preExClose) {
          filledDate = daily[i]!.tradeDate
          tradingDays = i - exIndex + 1
          break
        }
        // 除息日之後股價有一次不是漲跌的跳動（分割、減資、之後另一次除權息；0050 2025-06 一拆四）：之後的收盤價跟除息前不是同一個股數基準，
        // 再比下去會說「一直沒填息」。除息日本身那一跳就是配息，不算（2026-10-18）
        if (i > exIndex && isPriceBreak(daily[i - 1]!.close, daily[i]!.close)) {
          broken = true
          break
        }
      }
      fills.push(broken ? { ...base, preExClose, unavailableReason: 'price-break' } : { ...base, preExClose, filledDate, tradingDays })
    }
  }
  // Newest first, the same order the 歷年股利 table already uses.
  return fills.sort((a, b) => b.exDividendDate.localeCompare(a.exDividendDate))
}

// GET /stocks/:symbol/metric-provenance — the metric pages' calculation-audit table（2026-09-20 起，原本是徽章頁的）.
// timeframe 帶頁面的期別（2026-12-02）：不帶時上游給那支指標自己的預設（單季或近四季），5 個年度頁（盈餘發放率、股利保障倍數…）
// 因此拿到近四季的輸入，表格描述的不是頁面那個數字。上游給不了那個期別時回別的期別、沒有列（盈餘發放率的年度只有近四季）
export const cachedMetricProvenance = defineCachedFunction(
  (symbol: string, metricCode: string, timeframe: string) => businessFetch<MetricProvenanceResponse>(`/stocks/${symbol}/metric-provenance`, { query: { metricCode, timeframe } }),
  { name: 'stock-metric-provenance', getKey: (symbol, metricCode, timeframe) => `${symbol}:${metricCode}:${timeframe}`, ...swrCache(TTL_FUNDAMENTALS, TTL_STATIC) }
)

// cachedPeerGroup / cachedPeerValues (GET /stocks/:symbol/peer-group, POST /screener/values for
// the peer table) removed 2026-09-20 — analysis-ts hard-deleted GET /companies/peer-group with
// no replacement (commit a7489d65).

// GET /stocks/:symbol/financial-statement — 查詢參數是西元 fiscalYear＋整數 fiscalQuarter（2026-10-10 業務中台 d8f4753，
// 取代民國 year＋字串 season）；兩個都不帶＝最新一期。回應的期別也是西元 fiscalYear／fiscalQuarter（2026-10-10 起）；科目 key 是 mops 第三階段（2026-10-12）之後的長名。
// timeframe：Q 單季、YTD 年初累計（2026-10-17 上游加的，不帶就是 Q）
export const cachedFinancialStatement = defineCachedFunction(
  (symbol: string, statementType: StatementType, fiscalYear: number | null, fiscalQuarter: number | null, timeframe: FinancialStatementResponse['timeframe']) =>
    businessFetch<FinancialStatementResponse>(`/stocks/${symbol}/financial-statement`, {
      query: { statementType, timeframe, ...(fiscalYear && fiscalQuarter ? { fiscalYear, fiscalQuarter } : {}) }
    }),
  {
    name: 'stock-financial-statement',
    getKey: (symbol, statementType, fiscalYear, fiscalQuarter, timeframe) => `${symbol}:${statementType}:${fiscalYear ?? 'latest'}:${fiscalQuarter ?? 'latest'}:${timeframe}`,
    ...swrCache(TTL_STATEMENTS, TTL_STATIC)
  }
)

// GET /stocks/:symbol/financial-statement-history（2026-11-20，數據中台 0d7362c、業務中台照轉）：同一張報表最近 limit 季（上限 40），一次讀完。
// 逐季組成的兩支（資產負債 32 季、現金流量 35 季）原本冷的時候一季一次 /financial-statement，11-20 抽樣時兩波共 12,600 次撞到業務中台每台
// 每分鐘 6,000 次的上限。不帶終點季時從這家公司自己申報到的最新一季往回數，所以 limit 季都是真的資料，中間缺的季才是 found:false
// last：讀到哪一季為止（業務中台的 fiscalYear＋fiscalQuarter，不給是最新一季）。一次最多 40 季，要更早的就從最舊那一季的前一季再讀一段
export const cachedStatementHistory = defineCachedFunction(
  (symbol: string, statementType: StatementType, limit: number, last: { fiscalYear: number; fiscalQuarter: number } | null = null) =>
    businessFetch<FinancialStatementHistoryResponse>(`/stocks/${symbol}/financial-statement-history`, { query: { statementType, limit, ...last } }),
  { name: 'stock-financial-statement-history', getKey: (symbol: string, statementType: StatementType, limit: number, last: { fiscalYear: number; fiscalQuarter: number } | null = null) => `${symbol}:${statementType}:${limit}${last ? `:${last.fiscalYear}Q${last.fiscalQuarter}` : ''}`, ...swrCache(TTL_STATEMENTS, TTL_STATIC) }
)

// GET /stocks/:symbol/book-value-breakdown — 每股淨值的逐年變動拆解（業務中台 2026-09-27 上線）。
// 查無權益變動表回 entries: []（200，不是 404），所以呼叫端不需要處理 404。
// 本期淨利業務中台用 IFRS 名 profitLossAttributableToOrdinaryEquityHoldersOfParentEntityPerShare，站內叫 netIncome
export const cachedBookValueBreakdown = defineCachedFunction(
  async (symbol: string): Promise<StockBookValueBreakdownResponse> => {
    const response = await businessFetch<StockBookValueBreakdownResponse>(`/stocks/${symbol}/book-value-breakdown`)
    return {
      ...response,
      entries: response.entries.map(entry => ({ ...entry, netIncome: (entry as unknown as Record<string, number>).profitLossAttributableToOrdinaryEquityHoldersOfParentEntityPerShare! }))
    }
  },
  { name: 'stock-book-value-breakdown', getKey: symbol => symbol, ...swrCache(TTL_STATEMENTS, TTL_STATIC) }
)

// ---- Page plans for /api/stock/:code/series ------------------------------------------------
//
// Every group is timeframe-pure（業務中台 400s a whole request if one code doesn't support the
// basis）and ≤ 10 codes（業務中台's cap）; each code's allowed timeframes were checked against
// GET /metrics' own field keys on 2026-09-19. Group names are stable identifiers the digest
// composable reads by name（useStockPageDigest.ts）— rename with care.
//
// The `_1` groups are the digest's "latest period" facts（same code sets the 2026-09-19 digest
// already used, so the meta descriptions don't change wording）; the `_20`/`_40` groups feed the
// pages' visible tables AND pre-warm the card composables' caches — a card whose own request is a
// subset of one of these（same symbol/timeframe, codes ⊆, limit ≤）renders in SSR without a call
// of its own（useMetricsHistory.ts's superset hit）.

interface SeriesGroupPlan {
  timeframe: MetricsHistoryTimeframe
  codes: string[]
  limit: number
}

const SERIES_GROUPS = {
  TTM_CORE_1: { timeframe: 'TTM', codes: ['eps', 'roe', 'roa', 'grossMargin', 'operatingMargin', 'netProfitMargin', 'ocfPerShare', 'fcfPerShare', 'dividendPerShare', 'dividendPayoutRatio'], limit: 1 },
  FY_CORE_1: { timeframe: 'FY', codes: ['consecutiveDividendYears', 'consecutiveProfitYears'], limit: 1 },
  // 股利、EPS、營收的 5 年成長率（2026-12-09 起是合成一支的新代碼＋5Y_FY，原本是 FY_CORE_1 裡的 dividendGrowthRate5y 等）
  FY5_CORE_1: { timeframe: '5Y_FY', codes: ['dividendGrowthRate', 'epsCagr', 'revenueCagr'], limit: 1 },
  TTM_PER_SHARE_1: { timeframe: 'TTM', codes: ['revenuePerShare', 'eps', 'ocfPerShare', 'fcfPerShare', 'dividendPerShare'], limit: 1 },
  // 配息從哪來整頁改成年度（2026-09-25，使用者定案「整頁改成年度」）。損益表那條鏈的 15 支每股金額
  // 在同一天全部拿得到 FY 了，所以瀑布圖不必再用三率去推導金額——直接讀申報值，而且鏈的最後一格就是
  // 年報公告的 EPS。股利那一格從 dividend-history 讀，它的 fiscalYear 是盈餘所屬年度，跟這裡的
  // 會計年度是同一年，所以整條鏈第一次落在同一段盈餘上。
  //
  // 拆兩組是因為 metricCodes 上限是 10（實測送 12 個回 400）。limit 5 而不是 1：最新年度不一定完整
  // ——773 家的 114 年報還沒匯入，抽樣 20 檔有 14 檔最新只到 113 年度——所以要往回找第一個「每個科目
  // 都有值」的年度，不能只拿最後一筆。
  FY_CHAIN_1: { timeframe: 'FY', codes: ['revenuePerShare', 'operatingCostsPerShare', 'grossProfitPerShare', 'operatingExpensePerShare', 'netOtherIncomeExpensesPerShare', 'operatingIncomePerShare', 'pretaxIncomePerShare', 'eps'], limit: 5 },
  FY_CHAIN_2: { timeframe: 'FY', codes: ['nonOperatingIncomeExpensesPerShare', 'incomeTaxExpensePerShare', 'nonControllingInterestsPerShare', 'sellingExpensePerShare', 'administrativeExpensePerShare', 'researchAndDevelopmentExpensePerShare', 'preferredDividendsPerShare'], limit: 5 },
  Q_BVPS_1: { timeframe: 'Q', codes: ['bvps'], limit: 1 },
  // The stock's own PE/PB quarterly history for the digest's percentile sentences.
  PE_TTM_20: { timeframe: 'TTM', codes: ['peRatioExchangeBasis'], limit: 20 },
  PB_Q_20: { timeframe: 'Q', codes: ['pbRatio'], limit: 20 },
  // 公司健檢 — one 20-quarter 單季 table per section, 5 calls for 41 codes.
  // 配股配息 — the 配息數列 table（all available quarters）; StockDividendCashChainCard's four
  // codes are a subset, so that card renders in SSR from this group.
  TTM_DIV_40: { timeframe: 'TTM', codes: ['dividendPerShare', 'dividendPayoutRatio', 'dividendCoverageRatio', 'shareholderYield', 'buybackYield', 'fcfPerShare', 'ocfPerShare', 'eps'], limit: 40 },
  TTM_CYCLE_20: { timeframe: 'TTM', codes: ['inventoryDays', 'receivablesDays', 'payablesDays', 'operatingCycle', 'cashConversionCycle', 'inventoryToRevenueRatio'], limit: 20 },
  // 基本資料頁的「經營團隊一年領多少？」（2026-11-22，數據中台 B 批第 6 項）：年報才有，近 5 年
  FY_KEY_MGMT_5: { timeframe: 'FY', codes: ['keyManagementCompensation', 'keyManagementShareBasedPayment', 'keyManagementCompensationToNetIncome'], limit: 5 },
  // 同一頁的「員工一年領多少？」（2026-12-13）：非主管全時員工的人數、平均數、中位數，每年 6 月底公布，近 5 年；男女的平均數與中位數（12-15）只寫最新年度一句
  FY_STAFF_PAY_5: { timeframe: 'FY', codes: ['nonManagerialEmployeeCount', 'nonManagerialEmployeeSalaryMean', 'nonManagerialEmployeeSalaryMedian', 'nonManagerialMaleEmployeeSalaryMean', 'nonManagerialMaleEmployeeSalaryMedian', 'nonManagerialFemaleEmployeeSalaryMean', 'nonManagerialFemaleEmployeeSalaryMedian'], limit: 5 },
  // 背書保證與資金貸與頁（2026-11-23，數據中台第 4 項）：圖的兩條占淨值比，加上關係人交易那一段答句的銷貨、進貨比；近 8 年
  Q_GUARANTEES_40: { timeframe: 'Q', codes: ['endorsementGuaranteeToEquity', 'loansToOthersToEquity', 'relatedPartySalesToRevenue', 'relatedPartyPurchasesToCostOfRevenue'], limit: STOCK_CHART_HISTORY_LIMIT },
  // 轉投資頁（同日，第 5 項）：大陸投資帳面占淨值比，近 8 年
  Q_MAINLAND_40: { timeframe: 'Q', codes: ['mainlandChinaInvestmentToEquity'], limit: STOCK_CHART_HISTORY_LIMIT },
  // 查核與資金頁（2026-12-22）：現金與有息負債占總資產的兩條線（app/utils/audit-and-funds.ts 加總），加上對照數字的四支；10 支剛好是一次的上限
  Q_FUNDS_40: { timeframe: 'Q', codes: ['cashToAssetsRatio', 'currentFinancialAssetsToAssets', 'shortTermBorrowingsToAssets', 'currentPortionOfLongTermDebtToAssets', 'longTermBorrowingsToAssets', 'bondsPayableToAssets', 'endorsementGuaranteeToEquity', 'loansToOthersToEquity', 'mainlandChinaInvestmentToEquity', 'receivablesOverdueRatio'], limit: STOCK_CHART_HISTORY_LIMIT },
  // 同一頁的每年每股盈餘、現金與股利（第四季的近四季就是那一年），與對照數字的三支；20 季剛好湊得到五個完整年度
  TTM_FUNDS_20: { timeframe: 'TTM', codes: ['eps', 'ocfPerShare', 'fcfPerShare', 'dividendPerShare', 'grossMargin', 'rdIntensity', 'receivablesDays'], limit: 20 },
} satisfies Record<string, SeriesGroupPlan>

export type SeriesGroupName = keyof typeof SERIES_GROUPS

interface SeriesPagePlan {
  groups: SeriesGroupName[]
  dividendHistory?: boolean
  // Implies dividendHistory — the fills are computed FROM it, plus the daily closes.
  dividendFills?: boolean
}

// Order matters: the digest keeps the FIRST group that carries a code, so the TTM "latest"
// groups come before the 單季 tables' groups on pages that have both（近四季 EPS in the lead
// sentence, 單季 EPS in the table）.
const SERIES_PLANS: Record<StockSeriesPage, SeriesPagePlan> = {
  // FY_CORE_1 feeds the index page's FAQ（連續配息年數）.
  index: { groups: ['TTM_CORE_1', 'FY_CORE_1', 'FY5_CORE_1', 'PE_TTM_20', 'PB_Q_20'] },
  // 殖利率在全市場（有配息公司）的排名與百分位 2026-10-23 拿掉：頁面 10/15 就不畫了（使用者：「跟其他配息公司比，殖利率在哪裡
  // 這個先刪掉。我另外想想怎麼辦」），每次讀這頁還多打一次 GET /screener/company-rank。要放回來從 git 找 cachedCompanyRank
  dividend: { groups: ['TTM_DIV_40', 'FY_CORE_1', 'FY5_CORE_1'], dividendHistory: true, dividendFills: true },
  // 配息從哪來（2026-09-24）— no new group: TTM_CORE_1 already carries the three margins, eps and
  // dividendPayoutRatio, and TTM_PER_SHARE_1 already carries revenuePerShare plus the per-share
  // cash figures. Between them every link of the chain is covered, so this page costs one more
  // cache key rather than one more upstream call shape.
  //
  // The final hop（÷ 股價）is deliberately NOT here: dividendYield's only cadence is EOD, so it
  // comes off the summary endpoint with the price it was computed from, never from this series.
  // That mismatch is the page's own subject, not a gap — see the page's second question.
  // dividendHistory 2026-09-25: 盈餘發放率改讀盈餘所屬年度（見那一頁自己的註解）。這支端點的
  // fiscalYear 就是盈餘歸屬年度不是發放年度，而近四季那支的分子是發放窗口——兩者答的是不同問題。
  // 現金循環的組成（2026-09-26）。五支一組拿，因為這一頁的重點就是它們互相加減得出來——分開拿會讓
  // 「同一期的五個數字」變成五次可能落在不同快取世代的讀取，而那正好會讓恆等式在畫面上對不起來。
  //
  // 只有 TTM：這六支上游沒有 Q 也沒有 FY（2026-09-26 實測）。20 期是刻意的——最深的 2330 有 24 期、
  // 典型 19 期，取 20 不會浪費也不會截掉多少。
  'cash-cycle': { groups: ['TTM_CYCLE_20'] },
  'financial-statements': { groups: ['TTM_PER_SHARE_1', 'Q_BVPS_1'] },
  profile: { groups: ['FY_KEY_MGMT_5', 'FY_STAFF_PAY_5'] },
  guarantees: { groups: ['Q_GUARANTEES_40'] },
  investments: { groups: ['Q_MAINLAND_40'] },
  'audit-and-funds': { groups: ['Q_FUNDS_40', 'TTM_FUNDS_20'] }
}

export function isStockSeriesPage(value: string): value is StockSeriesPage {
  return Object.prototype.hasOwnProperty.call(SERIES_PLANS, value)
}

export async function runStockSeriesPlan(symbol: string, page: StockSeriesPage): Promise<StockSeriesResponse> {
  const plan = SERIES_PLANS[page]
  const [groupResults, dividendHistory, dailyCloses] = await Promise.all([
    Promise.all(
      plan.groups.map(async name => {
        const group = SERIES_GROUPS[name]
        return [name, await settle(cachedMetricsHistory(symbol, group.timeframe, group.codes, group.limit))] as const
      })
    ),
    plan.dividendHistory ? settle(cachedDividendHistory(symbol)) : Promise.resolve(undefined),
    plan.dividendFills ? settle(cachedDailyPrices(symbol)) : Promise.resolve(undefined)
  ])
  const groups: StockSeriesResponse['groups'] = {}
  for (const [name, series] of groupResults) groups[name] = series
  const response: StockSeriesResponse = { symbol, page, groups }
  if (dividendHistory !== undefined) response.dividendHistory = dividendHistory
  // Both inputs can fail independently; either one missing means no fills rather than a partial
  // table, since a row without its pre-ex close says nothing.
  if (dailyCloses !== undefined) response.dividendFills = computeDividendFills(dividendHistory ?? null, dailyCloses ?? [])
  return response
}
