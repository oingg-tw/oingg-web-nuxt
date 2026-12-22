import type { LineChartEntry } from '~/components/stock/StockMultiSeriesLineChart.vue'

// 均線頁的文字與圖的整理（2026-12-23）。只寫位置、順序與日期，不寫黃金交叉、支撐、壓力，也不說接下來會怎樣
export const MOVING_AVERAGE_NAMES = { close: '收盤價', ma20: '20 日均線', ma60: '60 日均線', ma120: '120 日均線' } as const
export const MOVING_AVERAGE_ALIASES = { ma20: '月線', ma60: '季線', ma120: '半年線' } as const
const AVERAGES = ['ma20', 'ma60', 'ma120'] as const

// 1,000 元以上不寫小數（股價的升降單位是 5 元），同圖的刻度
export const averagePriceText = (value: number | null | undefined): string => (value == null ? '－' : groupThousands(value >= 1000 ? Math.round(value) : value.toFixed(2)))

export function movingAverageEntries(columns: MovingAverageColumns): LineChartEntry[] {
  return columns.dates.map((date, index) => ({ label: date, values: Object.fromEntries(MOVING_AVERAGE_LINES.map(line => [line, { value: columns[line][index] ?? null }])) }))
}

export interface MovingAverageRow { code: typeof AVERAGES[number]; name: string; alias: string; value: number | null; gapPct: number | null }
export function movingAverageRows(page: MovingAveragePage): MovingAverageRow[] {
  const close = page.days.close.at(-1) ?? null
  return AVERAGES.map((code) => {
    const value = page.days[code].at(-1) ?? null
    return { code, name: MOVING_AVERAGE_NAMES[code], alias: MOVING_AVERAGE_ALIASES[code], value, gapPct: value && close !== null ? (close / value - 1) * 100 : null }
  })
}

export function movingAverageAnswer(shortName: string, page: MovingAveragePage): string {
  const rows = movingAverageRows(page).filter(row => row.gapPct !== null)
  const start = `${shortName} ${page.tradeDate} 收盤 ${averagePriceText(page.days.close.at(-1))} 元`
  if (!rows.length) return `${start}。上市未滿 20 個交易日，還沒有均線。`
  const days = (list: MovingAverageRow[]) => `${list.map(row => row.code.slice(2)).join('、')} 日均線`
  const sides = [['高於', rows.filter(row => row.gapPct! > 0)], ['低於', rows.filter(row => row.gapPct! < 0)], ['等於', rows.filter(row => row.gapPct === 0)]] as const
  return `${start}，${sides.filter(([, list]) => list.length).map(([word, list]) => `${word} ${days(list)}`).join('，')}。`
}

const ORDER: Record<string, string> = { 1: '由高到低排', 0: '沒有照順序排', [-1]: '由低到高排' }
const ALIGNMENT: Record<string, string> = { 1: '是多頭排列', 0: '未形成排列', [-1]: '是空頭排列' }
export function alignmentAnswer(shortName: string, { maAlignment, maAlignmentSince }: MovingAveragePage['current']): string | null {
  const name = maAlignment === null ? undefined : ALIGNMENT[maAlignment]
  if (!name) return null
  // maAlignmentSince 是 null：往回一路都是同一個排列，看不到從哪天開始，就不寫
  return `${shortName}${name}${maAlignmentSince ? `，從 ${maAlignmentSince} 開始` : ''}。收盤價、20 日、60 日、120 日均線${ORDER[maAlignment!]}。`
}

export function aboveMa60Answer(page: MovingAveragePage): string | null {
  const months = page.current.closeAboveMa60Months
  const latest = page.checks.at(-1)
  if (months === null || !latest) return null
  if (!latest.above) return `0 個月，最近一次（${latest.date}）收盤價在 60 日均線之下。每個月看 10 日以後第一個交易日。`
  return `${months >= 12 ? '12 個月以上' : `${months} 個月`}，最近一次是 ${latest.date}。每個月看 10 日以後第一個交易日。`
}

export function weeklyDifAnswer(dif: MovingAveragePage['dif']): string | null {
  if (!dif) return null
  const text = minusSign(dif.value.toFixed(2))
  return `${dif.value > 0 ? '正的' : dif.value < 0 ? '負的' : '剛好是 0'}，截至 ${dif.date} 那一週是 ${text} 元。`
}
