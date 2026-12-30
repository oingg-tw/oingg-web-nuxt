import type { MetricsHistoryEntry, MetricsHistoryPoint, MetricsHistorySeries, MetricsHistoryTimeframe } from '#shared/types/metrics-history'
// 2026-10-01：從 StockMetricDetailPage.vue 抽出來，因為徽章頁也要那張「歷年變化」表（使用者：
// 「roe 沒有歷年變化的表格又是為什麼?」）。抽的是**計算**不是版面——版面在
// StockMetricHistorySection.vue，而指標頁除了那張表之外還要用同一組數字算 <title>、meta
// description 與開頭那一句，所以不能只有元件、必須有一份共用的函式。

// 名字避開 useMetricHistoryChartOption.ts 的 MetricHistoryPoint（那是圖表的點，只有 x/y）：
// 自動 import 的全域命名空間是平的，同名會被忽略其中一個。
export interface MetricHistoryEntryPoint extends MetricsHistoryEntry {
  point: MetricsHistoryPoint | null
}

// 歷年變化表用哪一份序列（2026-10-12「指標表格的歷史 統一用 單季 口徑」）：單季有任何一期有數值就用單季；
// 沒有單季口徑的指標（本益比、盈餘發放率、庫藏股殖利率等只有近四季或年度的）退回頁面本身的口徑。
export function pickQuarterlyHistory(
  quarterly: MetricsHistorySeries | null | undefined,
  series: MetricsHistorySeries | null | undefined,
  metricCode: string
): MetricsHistorySeries | null {
  if (quarterly?.entries.some(entry => entry.values[metricCode]?.value != null)) return quarterly
  return series ?? null
}

// 業務中台 回傳由舊到新；表格與開頭那一句要的都是由新到舊。
// 值為 null 但**帶理由**的那一期要留著（不是沒資料，是算不出來，見 metricCellText 的註解），
// 所以濾掉的只有「這一期根本沒有這支指標的紀錄」。
export function metricHistoryPoints(entries: MetricsHistoryEntry[], metricCode: string, timeframe?: MetricsHistoryTimeframe): MetricHistoryEntryPoint[] {
  return entries
    .filter(entry => !undisclosedQuarter(metricCode, entry, timeframe))
    .map(entry => ({ ...entry, point: entry.values[metricCode] ?? null }))
    .filter(entry => entry.point !== null)
    .reverse()
}

// 只在半年報、年報揭露的指標（2026-11-22，銀行資本適足率；彰銀等 5 家實測只有 Q2、Q4 有值）：Q1、Q3 沒有值是因為不揭露，不是缺資料，
// 照「中間的缺口留空」畫會變成一顆顆斷開的點。那兩季沒有值時整期拿掉，圖、表、開頭那一句都只剩 Q2、Q4；真的有值就照畫。
// 數據中台同日起不再寫這兩季的列（v3），這裡還擋得到的是跟別的指標一起抓時別人的 Q1、Q3，與 absentPeriods 補進來的未申報列
// 年度、N 年期（timeframe）只留第四季那一列（2026-12-22）：連續獲利年數、營收複合成長率這幾支，上游每一季重複最近一個完整年度的數字，
// 期別只寫年，表上會變成四列「2025 年」，還沒過完的那一年也會出現
const HALF_YEARLY_METRICS = new Set(['bankCarRatio', 'groupCapitalAdequacyRatio'])
export function undisclosedQuarter(metricCode: string, entry: Pick<MetricsHistoryEntry, 'fiscalQuarter' | 'values'>, timeframe?: MetricsHistoryTimeframe): boolean {
  if (timeframe && isAnnualTimeframe(timeframe)) return entry.fiscalQuarter !== null && entry.fiscalQuarter !== 4
  return HALF_YEARLY_METRICS.has(metricCode) && (entry.fiscalQuarter === 1 || entry.fiscalQuarter === 3) && entry.values[metricCode]?.value == null
}

// 型錄單位是千元的（銀行的資產負債、主要管理階層薪酬）換成元：畫面照 億／兆 寫，不寫成「922.4萬千元」（2026-12-22）
export const metricScale = (unit: string | null | undefined) => (unit === '千元' ? 1000 : 1)
export function scaleHistory<T extends { entries: MetricsHistoryEntry[] } | null>(series: T, scale: number): T {
  if (!series || scale === 1) return series
  const scaled = (point: MetricsHistoryPoint | null | undefined) => (point?.value == null ? point : { ...point, value: point.value * scale })
  return { ...series, entries: series.entries.map(entry => ({ ...entry, values: Object.fromEntries(Object.entries(entry.values).map(([code, point]) => [code, scaled(point)])) })) } as T
}

// A null with a REASON is not the same thing as no data, and this table was printing both as
//「尚無資料」until 2026-09-22. What surfaced it: analysis-ts added a zero-denominator guard to four
// cash-flow metrics（fcfConversionRate among them）, so 1101's last four quarters went from a wild
// number to null with `zero_or_negative_denominator` — the ratio is undefined because free cash
// flow was zero or negative, which is a fact about the company, not a gap in the data.
//
// Reuses the labels and the title-attribute convention StockHistoricalStatisticsTable already
// uses（app/utils/metric-null-reason.ts）rather than inventing another wording: 不適用 for the industry case, 無法計算 for the rest, with the specific reason in
// the cell's own title. Only「no record at all」still reads 尚無資料.
// isLowerBound：數到資料起點，寫「13年以上」；單位寫在欄名上的格子（unit 是空的）寫「13 以上」
export function metricCellText(point: { value: number | null; nullReason: string | null; isLowerBound?: boolean } | null | undefined, unit: string): string {
  if (!point) return '尚無資料'
  if (point.value !== null) return `${formatSignificantDigits(point.value, 4)}${unit}${point.isLowerBound ? `${unit ? '' : ' '}以上` : ''}`
  return nullReasonShortText(point.nullReason)
}

// 歷史表最多列幾期：近 5 年（2026-09-21，使用者：「任何指標的歷史，放五年就好，足夠了」）。圖表的資料抓到 10 年（40 期，近10年選得到、起點跟指標頁同一年）
//（STOCK_CHART_HISTORY_LIMIT，2026-11-19），表格不跟著變長：杜邦、財報三率、償債能力頁的表截在這裡
export const HISTORY_TABLE_PERIODS = 20

// 杜邦、財報三率、償債能力的歷史表：最新一期往回 5 年，新的在上。照日曆算（calendarWindowStart，2026-11-24）：半年報的年份一年只有兩點，
// 照期數截 20 列會列到六、七年前；讀不出季別（年度）時照舊截 20 列
export function historyTableRows<T extends { fiscalYear: number; fiscalQuarter: number | null }>(ascending: T[]): T[] {
  const indexes = calendarIndexes(ascending.map(entry => `${entry.fiscalYear}Q${entry.fiscalQuarter}`), 4)
  return (indexes ? ascending.slice(calendarWindowStart(indexes, '近5年', 4)) : ascending.slice(-HISTORY_TABLE_PERIODS)).reverse()
}

// 每月一列的歷史表（月營收、月營收年增率、REIT 的淨值與成交量）：一樣是最近 5 年，新的在上，圖照舊用全部的月份。原本全列，月營收 132 列、
// 手機上七個螢幕高，REIT 淨值 249 列（2026-12-30，使用者：「月營收年增率歷年變化如何 這邊筆數會不會太多?」）。monthOf 回 YYYY-MM
export function monthlyTableRows<T>(ascending: T[], monthOf: (row: T) => string): T[] {
  const last = ascending.at(-1)
  if (!last) return []
  const since = `${Number(monthOf(last).slice(0, 4)) - 5}${monthOf(last).slice(4)}`
  return ascending.filter(row => monthOf(row) > since).reverse()
}

// 個股頁每一張「一列一期」的歷史表共用的問句、答句與表名（2026-10-13，使用者：「每個表格的標題文字內容都不太一樣」，選了
// 問句統一「X的Y歷年變化如何？」、caption 一律藏起來）。label 同時是 <caption>（visually-hidden）與 SharedTable 的 label，
// check-stock-pages 斷言兩者相同。答句交代表格涵蓋多久，讀者不必數列數；頁面有其他帶數字的話接在這一句後面，不取代它。
export function historyTableText(options: { shortName: string; code: string; topic: string; basis?: string; count: number; countUnit?: string; from: string; to: string }) {
  const basis = options.basis ? `（${options.basis}）` : ''
  return {
    question: `${options.shortName}的${options.topic}歷年變化如何？`,
    // 「至」前面是中文字不空格（2012 年至 2025 年），是英數字才空（2021 Q4 至 2026 Q3）
    answer: `${options.basis ?? ''}共 ${options.count} ${options.countUnit ?? '期'}，涵蓋 ${options.from}${/[\dA-Za-z]$/.test(options.from) ? ' ' : ''}至 ${options.to}。`,
    label: `${options.shortName} ${options.code} 的${options.topic}逐期數據${basis}`
  }
}

// Span of the table, stated in the section's own answer line so the reader knows how far back the
// numbers go without counting rows — this app holds itself to a 近10年 target for fundamentals and
// most symbols fall well short of it (a market-wide 2022Q1 data floor).
export function metricHistoryAnswer(
  points: MetricHistoryEntryPoint[],
  options: { shortName: string; topic: string; timeframe: MetricsHistoryTimeframe }
): string | null {
  if (points.length < 2) return null
  const oldest = points[points.length - 1]!
  const newest = points[0]!
  return historyTableText({ ...options, code: '', basis: timeframeLabel(options.timeframe), count: points.length, from: periodLabel(oldest, options.timeframe), to: periodLabel(newest, options.timeframe) }).answer
}

// 頭尾整期沒有值的期別修掉、中間的留著（2026-09-23 杜邦定的，2026-11-11 財報三率與償債能力比率跟進）：中間的洞是關於資料的事實，
// 濾掉的話類別軸把洞前後兩期畫成相鄰、線直接接過去（3158 財報三率的近四季跨過 2024Q1、Q3，使用者選了空白照留、滑過去寫原因）
export function trimEmptyEnds<T>(list: readonly T[], hasValue: (entry: T) => boolean): T[] {
  const first = list.findIndex(hasValue)
  return first < 0 ? [] : list.slice(first, list.findLastIndex(hasValue) + 1)
}
