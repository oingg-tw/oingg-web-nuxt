import { recentDaysAndWeekEnds } from './moving-averages.ts'

// 技術指標頁（/stock/{code}/technical-indicators，2026-12-25）。數據中台的 technical-indicator-history 一次給 10 年的每一天與每一週；圖只要最近一年的
// 每一天、更早的每週最後一天，伺服器先挑好再送（同均線頁）。指標一律用上游算好的，這裡不算
export const DAILY_INDICATORS = ['kdK', 'kdD', 'rsi14', 'macdDif', 'macdDifEma9', 'macdHistogram'] as const
export const WEEKLY_INDICATORS = ['kdK', 'kdD'] as const
type Columns<K extends string> = { dates: string[]; adjustedClose: (number | null)[] } & Record<K, (number | null)[]>
export type DailyTechnicalColumns = Columns<typeof DAILY_INDICATORS[number]>
export type WeeklyTechnicalColumns = Columns<typeof WEEKLY_INDICATORS[number]>

export interface TechnicalIndicatorHistory { symbol: string; tradeDate: string; daily: DailyTechnicalColumns; weekly: WeeklyTechnicalColumns }
// days：最近一年的每一天；weeks：十年裡每週最後一天的日指標；weekly：週 KD（用週線算的，跟 weeks 不是同一組數字）
export interface TechnicalPage { tradeDate: string; days: DailyTechnicalColumns; weeks: DailyTechnicalColumns; weekly: WeeklyTechnicalColumns }

export function technicalPageOf({ tradeDate, daily, weekly }: TechnicalIndicatorHistory): TechnicalPage | null {
  if (!daily.dates.length) return null
  const { days, weeks } = recentDaysAndWeekEnds(daily.dates)
  const pick = (indexes: number[]) => Object.fromEntries(['dates', 'adjustedClose', ...DAILY_INDICATORS].map(key => [key, indexes.map(index => daily[key as 'kdK'][index] ?? null)])) as unknown as DailyTechnicalColumns
  return { tradeDate, days: pick(days), weeks: pick(weeks), weekly }
}
