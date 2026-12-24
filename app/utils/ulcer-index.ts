import type { LineChartEntry } from '~/components/stock/StockMultiSeriesLineChart.vue'

// 潰瘍指數個股頁（2026-12-05，使用者在設計圖 https://claude.ai/artifact/QMs1L7jvBSpgNb7jVp7TDU 選 B：兩張卡片，歷史不放表格，
// 指標速覽的卡片能釘、不放預設）。資料是數據中台算好的 ulcer-breakdown（業務中台照轉 GET /stocks/{symbol}/ulcer-breakdown?lookbackYears=）：
// current 是這段期間的兩個指數與最大回落，drawdown 是期間內每天離期間起點以來最高收盤跌多少（含息還原、≤ 0），history 是每個月底的同一段
// 期間的兩個指數（約 132 個月）。網站只寫句子、排版；算法、無風險利率、年化都是數據中台的。
// 兩個「N 年」要分開：計算期間（1／3／5／10 年，lookbackYears，等於篩選欄位的期別）是頁首的切換；歷史圖的「近N年」是圖要畫哪幾年
export interface UlcerCurrent {
  tradeDate: string | null
  ulcerIndex: number | null
  ulcerIndexNullReason: string | null
  ulcerPerformanceIndex: number | null
  ulcerPerformanceIndexNullReason: string | null
  annualizedReturnPct: number | null
  averageRiskFreeRatePct: number | null
  maxDrawdownPct: number | null
  peakDate: string | null
  troughDate: string | null
}

export interface UlcerBreakdown {
  symbol: string
  lookbackYears: number
  current: UlcerCurrent | null
  drawdown: { dates: string[], drawdownPct: (number | null)[] } | null
  history: { months: string[], ulcerIndex: (number | null)[], ulcerPerformanceIndex: (number | null)[], nullReasons: (string | null)[] } | null
}

// 業務中台只收這四個（其他回 400），同篩選欄位 ulcerIndex 的 1Y／3Y／5Y／10Y_1D
export const ULCER_YEARS = [1, 3, 5, 10] as const
export type UlcerYears = typeof ULCER_YEARS[number]

// 網址的 ?years= 是讀者改得到的值：不認得的一律當近 1 年
export function ulcerYearsOf(value: unknown): UlcerYears {
  const years = Number(Array.isArray(value) ? value[0] : value)
  return (ULCER_YEARS as readonly number[]).includes(years) ? years as UlcerYears : 1
}

export const ulcerPercentText = (value: number | null | undefined): string => (typeof value === 'number' ? minusSign(`${value.toFixed(2)}%`) : '－')
export const ulcerRatioText = (value: number | null | undefined): string => (typeof value === 'number' ? minusSign(value.toFixed(2)) : '－')

// 「2026-10-06」寫成「10/6」；不是今年的寫年份（3、5、10 年的期間常跨年，已經下市的公司連最新一天都是好幾年前）
export function ulcerDateText(date: string | null | undefined, sameYearAs: string | null | undefined): string {
  if (!date) return ''
  const [year, month, day] = date.split('-')
  const short = `${Number(month)}/${Number(day)}`
  return sameYearAs && sameYearAs.slice(0, 4) === year ? short : `${year}/${short}`
}

// 「回落有多深」那一段的答句：最深一次跌多少（從哪天的高點到哪天）、最新一天離高點多少。2026-12-08 起卡片裡不再列四個數字（使用者：「裡面塞了
// 四個 數字…導致圖表功能失焦」，選甲），回落的兩個數字寫在這裡；潰瘍指數、潰瘍表現指數在各自那一段的答句。算不出來說原因，不寫「沒有」
export function ulcerAnswer(shortName: string, years: UlcerYears, breakdown: UlcerBreakdown | null | undefined, today: string): string {
  const current = breakdown?.current
  if (!current) return `目前沒有${shortName}的潰瘍指數。`
  const span = `近 ${years} 年`
  if (current.ulcerIndex === null) {
    return nullValueAnswer(shortName, span, '潰瘍指數', current.ulcerIndexNullReason) ?? `${shortName}${span}的潰瘍指數${nullReasonShortText(current.ulcerIndexNullReason)}。`
  }
  if (current.maxDrawdownPct === 0) return `${span}${shortName}沒有從高點回落過。`
  const peak = ulcerDateText(current.peakDate, today)
  // 高點寫了年份，低點也寫：「2025/9/10 高點到 8/25」讀起來像低點在前（優你康，2026-12-24）
  const trough = ulcerDateText(current.troughDate, current.peakDate?.slice(0, 4) === today.slice(0, 4) ? today : null)
  const when = peak && trough ? `（${peak} 高點到 ${trough}）` : ''
  const drop = typeof current.maxDrawdownPct === 'number' ? `最深一次跌 ${ulcerPercentText(Math.abs(current.maxDrawdownPct))}${when}` : ''
  const latest = ulcerLatestDrawdown(breakdown)
  const day = ulcerDateText(current.tradeDate, today)
  const now = typeof latest === 'number' && day ? (latest === 0 ? `${day} 收盤在高點` : `${day} 收盤離高點 ${ulcerPercentText(Math.abs(latest))}`) : ''
  const parts = [drop, now].filter(Boolean)
  return parts.length ? `${span}${parts.join('，')}。` : `${span}潰瘍指數 ${ulcerPercentText(current.ulcerIndex)}。`
}

// 回落曲線：每天一點；最大回落那一段（高點到谷底）畫成灰底（StockMultiSeriesLineChart 的 periods），圖例寫「最大回落」
export function ulcerDrawdownEntries(breakdown: UlcerBreakdown | null | undefined): LineChartEntry[] {
  const drawdown = breakdown?.drawdown
  if (!drawdown) return []
  return drawdown.dates.map((date, index) => ({ label: date, values: { drawdown: { value: drawdown.drawdownPct[index] ?? null } } }))
}

export function ulcerDrawdownPeriods(breakdown: UlcerBreakdown | null | undefined): { from: string, to: string, label: string }[] {
  const current = breakdown?.current
  return current?.peakDate && current.troughDate && current.maxDrawdownPct ? [{ from: current.peakDate, to: current.troughDate, label: '最大回落' }] : []
}

// 最新一天離高點多少（回落曲線的最後一點）
export function ulcerLatestDrawdown(breakdown: UlcerBreakdown | null | undefined): number | null {
  const list = breakdown?.drawdown?.drawdownPct ?? []
  for (let index = list.length - 1; index >= 0; index--) {
    if (typeof list[index] === 'number') return list[index]!
  }
  return null
}

export type UlcerHistoryKind = 'ulcerIndex' | 'ulcerPerformanceIndex'

// 每個月底的歷史：nullReasons 是一個陣列，潰瘍指數是 null 時放它的原因；潰瘍指數有值、潰瘍表現指數是 null 時放後者的原因（數據中台 12-05）。
// 潰瘍表現指數用潰瘍指數去除，潰瘍指數算不出來它也算不出來，原因同一個。頭尾都沒有值的月份不畫（上市前），中間的留空白
export function ulcerHistoryEntries(breakdown: UlcerBreakdown | null | undefined, kind: UlcerHistoryKind): LineChartEntry[] {
  const history = breakdown?.history
  if (!history) return []
  const values = history[kind]
  const entries = history.months.map((month, index) => {
    const value = values[index] ?? null
    const reason = history.nullReasons[index] ?? null
    const nullReason = value !== null ? null : kind === 'ulcerIndex' ? (history.ulcerIndex[index] === null ? reason : null) : reason
    return { label: month, values: { [kind]: { value, nullReason } } }
  })
  return trimEmptyEnds(entries, entry => entry.values[kind]!.value !== null)
}

// 第二段的答句：從哪一年起、最高是哪個月、最近一個月底
export function ulcerHistoryAnswer(years: UlcerYears, entries: LineChartEntry[], kind: UlcerHistoryKind): string {
  const points = entries.flatMap(entry => (typeof entry.values[kind]?.value === 'number' ? [{ month: entry.label!, value: entry.values[kind]!.value! }] : []))
  if (!points.length) return ''
  const highest = points.reduce((best, point) => (point.value > best.value ? point : best))
  const latest = points.at(-1)!
  const text = kind === 'ulcerIndex' ? ulcerPercentText : ulcerRatioText
  const monthText = (month: string) => `${month.slice(0, 4)} 年 ${Number(month.slice(5, 7))} 月`
  const name = kind === 'ulcerIndex' ? '潰瘍指數' : '潰瘍表現指數'
  return `每個月底的近 ${years} 年${name}，${points[0]!.month.slice(0, 4)} 年以來最高 ${text(highest.value)}（${monthText(highest.month)}），最近一個月底 ${text(latest.value)}。`
}
