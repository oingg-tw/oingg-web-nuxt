// 均線頁（/stock/{code}/moving-averages，2026-12-23 使用者選「四條線畫在一起」）。數據中台的 moving-average-history 一次給 10 年日資料
//（約 113 KB）；瀏覽器只要最近一年的每一天，更早的每週一點就夠畫，伺服器先併好（movingAveragePageOf）再送
export interface MovingAverageHistory {
  symbol: string
  // 計算日：不晚於今天的最後一個成交日
  tradeDate: string
  current: { maAlignment: number | null; maAlignmentSince: string | null; closeAboveMa60Months: number | null }
  daily: { dates: string[]; adjustedClose: (number | null)[]; ma20: (number | null)[]; ma60: (number | null)[]; ma120: (number | null)[] }
  // 每週最後一個成交日；計算日還在一週中間時那一週不出點
  weeklyDif: { dates: string[]; dif: (number | null)[] }
  // 每月 10 日（含）以後第一個交易日，最後一點是計算日
  ma60Checkpoints: { dates: string[]; above: (boolean | null)[] }
}

export const MOVING_AVERAGE_LINES = ['close', 'ma20', 'ma60', 'ma120'] as const
export type MovingAverageLine = typeof MOVING_AVERAGE_LINES[number]
// 欄放一起、不是一天一個物件：同樣的資料小一半
export type MovingAverageColumns = { dates: string[] } & Record<MovingAverageLine, (number | null)[]>

export interface MovingAveragePage {
  tradeDate: string
  current: MovingAverageHistory['current']
  days: MovingAverageColumns
  weeks: MovingAverageColumns
  checks: { date: string; above: boolean }[]
  dif: { date: string; value: number } | null
}

const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000
// 週一到週日算同一週（1970-01-01 是週四）
const weekOf = (iso: string) => Math.floor((dayNumber(iso) + 3) / 7)

export function movingAveragePageOf(history: MovingAverageHistory): MovingAveragePage | null {
  const { daily, weeklyDif, ma60Checkpoints } = history
  const count = daily.dates.length
  if (!count) return null
  const pick = (indexes: number[]): MovingAverageColumns => ({
    dates: indexes.map(index => daily.dates[index]!),
    close: indexes.map(index => daily.adjustedClose[index] ?? null),
    ma20: indexes.map(index => daily.ma20[index] ?? null),
    ma60: indexes.map(index => daily.ma60[index] ?? null),
    ma120: indexes.map(index => daily.ma120[index] ?? null)
  })
  const all = daily.dates.map((_, index) => index)
  const last = daily.dates[count - 1]!
  const yearAgo = `${Number(last.slice(0, 4)) - 1}${last.slice(4)}`
  const difAt = weeklyDif.dif.findLastIndex(value => value !== null)
  return {
    tradeDate: history.tradeDate,
    current: history.current,
    days: pick(all.filter(index => daily.dates[index]! >= yearAgo)),
    weeks: pick(all.filter(index => index === count - 1 || weekOf(daily.dates[index]!) !== weekOf(daily.dates[index + 1]!))),
    checks: ma60Checkpoints.dates.flatMap((date, index) => (ma60Checkpoints.above[index] == null ? [] : [{ date, above: ma60Checkpoints.above[index]! }])).slice(-12),
    dif: difAt < 0 ? null : { date: weeklyDif.dates[difAt]!, value: weeklyDif.dif[difAt]! }
  }
}
