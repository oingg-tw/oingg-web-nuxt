import { recentDaysAndWeekEnds } from './moving-averages.ts'

// ETF 價格走勢頁（/etf/{code}/price，2026-12-31 使用者：「ETF個別頁面 沒有價格歷史?」）。數據中台的每日行情有兩種還原過的收盤價：
// splitAdjustedClose 只把分割換算成今天的單位（0050 2025-06 一拆四，原本的收盤價會斷崖），adjustedClose 再把配息也扣回去。
// 十年的日資料併成最近一年的每一天與更早的每週一點再送（同均線頁）
export interface EtfPriceDay { tradeDate: string; splitAdjustedClose: number | null; adjustedClose: number | null }
// 沒配過息的 total 是 null：兩條線一樣，只畫一條
export interface EtfPriceColumns { dates: string[]; close: number[]; total: (number | null)[] | null }
export interface EtfPriceYear { year: number; lastDate: string; close: number; high: number; low: number }
export interface EtfPricePage {
  tradeDate: string
  days: EtfPriceColumns
  weeks: EtfPriceColumns
  // 新的在上；都是收盤價，今年的是到 lastDate 為止
  years: EtfPriceYear[]
}

// 圖給到 10 年，表格從那一年的一月起，第一列才是整年
export const etfPriceFrom = (end: Date) => `${end.getUTCFullYear() - 10}-01-01`

export function etfPricePageOf(entries: EtfPriceDay[]): EtfPricePage | null {
  // 沒成交的日子沒有收盤價（null，舊的是 0）
  const rows = entries.flatMap(({ tradeDate, splitAdjustedClose: close, adjustedClose: total }) => (close ? [{ tradeDate, close, total }] : [])).sort((a, b) => a.tradeDate.localeCompare(b.tradeDate))
  if (!rows.length) return null
  const paid = rows.some(row => row.total !== null && Math.abs(row.total - row.close) >= 0.01)
  const pick = (indexes: number[]): EtfPriceColumns => ({ dates: indexes.map(index => rows[index]!.tradeDate), close: indexes.map(index => rows[index]!.close), total: paid ? indexes.map(index => rows[index]!.total) : null })
  const { days, weeks } = recentDaysAndWeekEnds(rows.map(row => row.tradeDate))
  const years = new Map<number, EtfPriceYear>()
  for (const { tradeDate, close } of rows) {
    const year = Number(tradeDate.slice(0, 4))
    const before = years.get(year)
    years.set(year, { year, lastDate: tradeDate, close, high: Math.max(before?.high ?? close, close), low: Math.min(before?.low ?? close, close) })
  }
  return { tradeDate: rows.at(-1)!.tradeDate, days: pick(days), weeks: pick(weeks), years: [...years.values()].reverse() }
}

// 答句：最近的收盤價，近一年收盤最高、最低各在哪一天。上市未滿一年的寫從哪一天起
export function etfPriceAnswer({ tradeDate, days }: EtfPricePage): string {
  const at = (value: number) => `${etfPriceText(value)} 元（${days.dates[days.close.lastIndexOf(value)]}）`
  const yearAgo = `${Number(tradeDate.slice(0, 4)) - 1}${tradeDate.slice(4)}`
  // 一年前那天可能休市：最早的一天在一年前的兩週內就算滿一年
  const full = Date.parse(days.dates[0]!) - Date.parse(yearAgo) < 14 * 86_400_000
  return `${tradeDate} 收盤 ${etfPriceText(days.close.at(-1)!)} 元；${full ? '近一年' : `${days.dates[0]} 以來`}收盤最高 ${at(Math.max(...days.close))}、最低 ${at(Math.min(...days.close))}。`
}

export const etfPriceText = (value: number | null): string => (value === null ? '－' : groupThousands(value.toFixed(2)))
