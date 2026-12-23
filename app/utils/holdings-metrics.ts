// 投資組合指標的顯示文字（2026-10-07，交易績效與風險頁共用；GET /holdings/performance、/holdings/risk 的
// 欄位見業務中台的 openapi.json）。不 import 任何東西：scripts/check-holdings-metrics.mjs
// 直接用 node 跑它。
//
// 值是 6 位小數。null 不一律寫「－」——**每一種「沒有」各自命名**：樣本天數不夠、期間不滿一年、取不到
// 無風險利率，對讀者是三件不同的事（前兩件等久一點就會有，第三件不會）。只陳述數字與原因，不評價（投信投顧法）。

export type HoldingsMetricFormat = 'pct' | 'signedPct' | 'ratio' | 'money'

export const UNDER_A_YEAR = '期間未滿一年'
export const NO_RISK_FREE = '無風險利率暫時取不到'

// 共變異數與跟大盤比的那些要 120 個交易日（業務中台 的門檻）
export const COVARIANCE_MIN_DAYS = 120

// 負號是減號「−」（2026-11-03，使用者：「負號統一」；同 shared 的 minusSign，這個檔案不 import 所以自己換開頭那一個）
const minus = (text: string) => text.replace(/^-/, '−')

export function holdingsMetricText(value: number | null | undefined, format: HoldingsMetricFormat, missing = '－', digits?: number): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return missing
  if (format === 'ratio') return minus(value.toFixed(digits ?? 2))
  if (format === 'money') return `${minus(Math.round(value).toLocaleString('en-US'))} 元`
  const percent = (value * 100).toFixed(digits ?? 1)
  if (format === 'signedPct' && Number(percent) > 0) return `+${percent}%`
  return `${Number(percent) === 0 ? (0).toFixed(digits ?? 1) : minus(percent)}%`
}

export function sampleShortfall(days: number, required: number): string | null {
  return days < required ? `樣本不足（${days} 天，需 ${required} 天）` : null
}

// 第一個成立的原因；都不成立時是「－」
export function firstReason(...reasons: (string | null | false | undefined)[]): string {
  return reasons.find((reason): reason is string => !!reason) ?? '－'
}

// 「無風險利率：中央銀行公布的五大銀行一年期定存平均利率 1.70%（2026-08）」（央行網站的資料開放宣告要註明出處）。用最後一個月實際套用的那一筆，日期寫它的 sourceYearMonth
// 而不是 yearMonth——央行月報落後一到兩個月，寫 period 會讓人以為是即時利率（業務中台 的要求）。
export function riskFreeLine(riskFree: { rates: { yearMonth: string; ratePct: number; sourceYearMonth: string }[] } | null): string | null {
  const last = riskFree?.rates.at(-1)
  return last ? `無風險利率：中央銀行公布的五大銀行一年期定存平均利率 ${last.ratePct.toFixed(2)}%（${last.sourceYearMonth}）` : null
}

// 風險頁的那一行：「東聯互動 7738 2025-10-16 起、仁大 7767 無股價」——期間中才有股價（partial）或整段沒有股價（none）的持股
export function partialCoverageText(items: { label: string; priceHistoryAvailability: string; firstPriceDate: string | null }[]): string {
  return items.map(item => `${item.label} ${item.priceHistoryAvailability === 'none' ? '無股價' : `${item.firstPriceDate} 起`}`).join('、')
}

// 跟勞退基金、通膨、定存比（報酬與大盤頁，2026-12-23，使用者看過設計待選頁 #compare-with 選乙「那就用乙」）：這三種一個月才公布一次，所以
// 從月底算到月底，持股也只算同一段；每一種公布到的月份不同，各列寫自己的起訖。報酬是小數，算不出來時兩邊都是 null、原因寫在期間那一欄。
// 三種的報酬是數據中台算的，持股那一欄是業務中台算的
export interface OtherBenchmark {
  code: string
  portfolioReturn: number | null
  benchmarkReturn: number | null
  fromYearMonth: string | null
  toYearMonth: string | null
  nullReason: string | null
}

const OTHER_BENCHMARK_NAMES: Record<string, string> = { labor_pension_fund: '勞退基金', cpi: '通膨', one_year_deposit: '定存' }
const OTHER_BENCHMARK_REASONS: Record<string, string> = { less_than_one_month: '還不滿一個月', not_yet_published: '還沒公布', source_unavailable: '暫時沒有資料' }
const monthEndText = (yearMonth: string) => `${yearMonth.slice(0, 4)} 年 ${Number(yearMonth.slice(5))} 月底`

// 不認得的對照不列（說不出是跟什麼比）
export const otherBenchmarkRows = (items: OtherBenchmark[] | undefined): { name: string; value: string; market: string; meaning: string }[] =>
  (items ?? []).flatMap((item) => {
    const name = OTHER_BENCHMARK_NAMES[item.code]
    if (!name) return []
    const known = item.portfolioReturn !== null && item.benchmarkReturn !== null && item.fromYearMonth && item.toYearMonth
    return [{
      name,
      value: known ? holdingsMetricText(item.portfolioReturn, 'signedPct', '－', 2) : '－',
      market: known ? holdingsMetricText(item.benchmarkReturn, 'signedPct', '－', 2) : '－',
      meaning: known ? `${monthEndText(item.fromYearMonth!)}～${monthEndText(item.toYearMonth!)}` : OTHER_BENCHMARK_REASONS[item.nullReason ?? ''] ?? '暫時算不出來'
    }]
  })
