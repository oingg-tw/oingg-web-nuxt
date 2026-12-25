import { recentDaysAndWeekEnds } from './moving-averages.ts'

// 技術指標頁（/stock/{code}/technical-indicators，2026-12-25）。數據中台的 technical-indicator-history 一次給 10 年的每一天與每一週；圖只要最近一年的
// 每一天、更早的每週最後一天，伺服器先挑好再送（同均線頁）。指標一律用上游算好的，這裡不算
export const DAILY_INDICATORS = ['kdK', 'kdD', 'rsi14', 'macdDif', 'macdDifEma9', 'macdHistogram', 'mfi14', 'obv'] as const
// 成交量頁用的（2026-12-25，stockVolumePageOf）：成交量換算成今天的股數基準（分割、減資前後才能比），單位是股
export const DAILY_VOLUMES = ['volume', 'volumeMa5', 'volumeMa20', 'turnoverRate'] as const
export const WEEKLY_INDICATORS = ['kdK', 'kdD'] as const
type Columns<K extends string> = { dates: string[]; adjustedClose: (number | null)[] } & Record<K, (number | null)[]>
export type DailyTechnicalColumns = Columns<typeof DAILY_INDICATORS[number]>
export type WeeklyTechnicalColumns = Columns<typeof WEEKLY_INDICATORS[number]>

export interface TechnicalIndicatorHistory { symbol: string; tradeDate: string; daily: DailyTechnicalColumns & Record<typeof DAILY_VOLUMES[number], (number | null)[]>; weekly: WeeklyTechnicalColumns }
// days：最近一年的每一天；weeks：十年裡每週最後一天的日指標；weekly：週 KD（用週線算的，跟 weeks 不是同一組數字）
export interface TechnicalPage { tradeDate: string; days: DailyTechnicalColumns; weeks: DailyTechnicalColumns; weekly: WeeklyTechnicalColumns }

// 成交量頁的圖：最近一年每一天，更長的每個月日均。change：收盤跟前一天（前一個月底）比，柱子的顏色
export interface VolumePoint { date: string; close: number | null; volume: number | null; ma5: number | null; ma20: number | null; turnoverRate: number | null; change: number }
export interface VolumeMonth { month: string; averageDailyLots: number; close: number | null; change: number }
export function volumeSeriesOf({ daily }: Pick<TechnicalIndicatorHistory, 'daily'>): { days: VolumePoint[]; months: VolumeMonth[] } {
  // 股換成張，留一位小數（不到 1 張的也看得出來）
  const lots = (value: number | null | undefined) => (value == null ? null : Math.round(value / 100) / 10)
  const all = daily.dates.map((date, index): VolumePoint => ({
    date, close: daily.adjustedClose[index] ?? null, volume: lots(daily.volume[index]), ma5: lots(daily.volumeMa5[index]), ma20: lots(daily.volumeMa20[index]), turnoverRate: daily.turnoverRate[index] ?? null,
    change: index ? Math.sign((daily.adjustedClose[index] ?? 0) - (daily.adjustedClose[index - 1] ?? 0)) : 0
  }))
  const months = [...Map.groupBy(all, day => day.date.slice(0, 7))].map(([month, days]) => {
    // 收盤價先到、成交量還沒公布的那一天不算進日均
    const known = days.flatMap(day => (day.volume === null ? [] : [day.volume]))
    return { month, close: days.at(-1)!.close, averageDailyLots: known.length ? Math.round(known.reduce((sum, value) => sum + value, 0) / known.length * 10) / 10 : 0 }
  })
  const { days } = recentDaysAndWeekEnds(daily.dates)
  return { days: days.map(index => all[index]!), months: months.map((month, index) => ({ ...month, change: index ? Math.sign((month.close ?? 0) - (months[index - 1]!.close ?? 0)) : 0 })) }
}

export function technicalPageOf({ tradeDate, daily, weekly }: TechnicalIndicatorHistory): TechnicalPage | null {
  if (!daily.dates.length) return null
  const { days, weeks } = recentDaysAndWeekEnds(daily.dates)
  const pick = (indexes: number[]) => Object.fromEntries(['dates', 'adjustedClose', ...DAILY_INDICATORS].map(key => [key, indexes.map(index => daily[key as 'kdK'][index] ?? null)])) as unknown as DailyTechnicalColumns
  return { tradeDate, days: pick(days), weeks: pick(weeks), weekly }
}
