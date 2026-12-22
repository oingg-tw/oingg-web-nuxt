import type { MetricsHistoryEntry, MetricsHistorySeries } from './metrics-history'

// server/api/stock/[code]/margins.get.ts — everything /stock/:code/margins（財報三率, 2026-09-21）
// needs in one same-origin round trip.
//
// Its own page shape alongside StockMetricPageResponse, not a variant of it: a metric page
// answers 現在多少/以前多少 about ONE metric, and this page answers neither — it answers how three rates RELATE to each other down one income statement.
// That relationship is the page's whole content, and it needs five metricCodes read together per
// period, which neither of the other two responses can carry. Built as its own route file rather
// than a METRIC_PAGES entry for the same reason（its registry entry has a single `metricCode`）.
//
// Requested directly:「希望有頁面同時解釋 三率 的 關係」.
export interface StockMarginsPageResponse {
  symbol: string
  // Ascending (oldest first), as 業務中台 returns it, with every code in MARGIN_METRIC_CODES in each
  // period's own `values`. `null` when the history endpoint failed — the page degrades to its
  // definition/link content and goes noindex rather than erroring, same rule as the metric page.
  series: MetricsHistorySeries | null
  // 近四季（2026-11-01，使用者：「可以讓財報三率也有近四季選項嗎」）：同上、TTM 口徑。頁面預設照舊單季，切換是換資料不重抓（同杜邦頁）
  ttmSeries: MetricsHistorySeries | null
}

// The three rates themselves, in income-statement order (top to bottom) — this array's ORDER is
// what the chart's series order and the table's column order both read, so it is the one place
// that sequence is written down.
export const MARGIN_RATE_CODES = ['grossMargin', 'operatingMargin', 'netProfitMargin'] as const

// The two expense ratios that sit BETWEEN 毛利率 and 營業利益率, used only by the decomposition
// table. Both verified live against GET /metrics before this page was built: each has Q+TTM,
// hasProvenance: true, and a real series for every non-financial symbol sampled.
//
// operatingExpenseRatio is (推銷 + 管理) / 營收 — its own formulaLatex says so explicitly and
// measurement confirms it: 毛利率 − 營業費用率 − 研發費用率 ≈ 營業利益率 closes to ±0.01 on 6 of 7
// non-financial symbols sampled（2454 0.01, 1216 0.01, 1101 0.01, 2317 0.00, 3008 0.01, 1301 0.00;
// 2330 is 0.18, its 其他營業收益及費用 line）, whereas dropping rdIntensity leaves a residual equal
// to each company's R&D intensity（2330 5.89, 2454 25.82 — both match those companies' known R&D
// spend, 1216 0.17 for a food company with almost none）. So 研發 must be its own row here; it is
// NOT inside operatingExpenseRatio, despite what operatingMargin's own catalog `limitations` text
// currently says（reported to analysis-ts 2026-09-21）.
export const MARGIN_EXPENSE_CODES = ['operatingExpenseRatio', 'rdIntensity'] as const

// 純益率（2026-11-20，使用者對銀行與金控的這一頁「按照建議改」）：稅後損益 ÷ 淨收益（利息淨收益＋利息以外淨收益），銀行年報財務分析的
// 算法，數據中台的 netProfitToNetRevenue。只有銀行與金控有，所以序列裡有一期有值就是銀行或金控：這一頁與指標速覽只畫它，不畫券商口徑的
// 三率（銀行的 netProfitMargin 分母是利息收入總額＋非利息淨收益，跟金控比不起來）
export const NET_REVENUE_MARGIN_CODE = 'netProfitToNetRevenue'
export const usesNetRevenueMargin = (entries: MetricsHistoryEntry[]): boolean => entries.some(entry => entry.values[NET_REVENUE_MARGIN_CODE]?.value != null)

export const MARGIN_METRIC_CODES: string[] = [...MARGIN_RATE_CODES, ...MARGIN_EXPENSE_CODES, NET_REVENUE_MARGIN_CODE]

// 三率三升（0～3：幾個比率同時高過上一季與去年同季）。不放進 MARGIN_METRIC_CODES：它只有單季，近四季那一支帶了會被上游回 400
export const THREE_MARGINS_RISING_CODE = 'threeMarginsRising'
