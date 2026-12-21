import type { LineChartEntry } from '~/components/stock/StockMultiSeriesLineChart.vue'

// 個股輪廓組成指標的逐月歷史（2026-12-22，#factor-pages 甲，使用者：「組成指標頁照建議做」）：業務中台照轉數據中台的
// GET /stocks/{symbol}/metric-history。月營收算的三支併進月營收年增率頁當三段，股價算的兩支在距 52 週高點
// 那一頁（近三個月累計營收年增率與 52 週股價漲跌幅當天晚一點才有型錄說明：沒有說明就不畫，同估值倍數三支）。
// 文字只寫數字與期間，不寫強弱好壞，也不寫百分位（百分位只在個股輪廓頁）
export interface MetricHistoryEntry {
  yearMonth?: string
  tradeDate?: string
  value: number | null
  nullReason: string | null
}
export interface MetricHistoryResponse { entries: MetricHistoryEntry[] }

export type FactorHistoryCode = 'revenueYoy3m' | 'revenueYoy3mChange3m' | 'sus' | 'distanceFrom52wHigh' | 'priceReturn52w'
// 月營收的三支是月資料；股價的兩支是每天一筆，取每個月底（最後一點是最近一個交易日）。132 期＝10 年，同全站圖表最深的近10年
export const FACTOR_HISTORY: Record<FactorHistoryCode, { topic: string; timeframe: 'M' | '1Y_1D'; unit: string }> = {
  revenueYoy3m: { topic: '近三個月累計營收年增率', timeframe: 'M', unit: '%' },
  revenueYoy3mChange3m: { topic: '近三個月營收年增率變化', timeframe: 'M', unit: '個百分點' },
  sus: { topic: '標準化未預期營收', timeframe: 'M', unit: '個標準差' },
  distanceFrom52wHigh: { topic: '距 52 週高點', timeframe: '1Y_1D', unit: '%' },
  priceReturn52w: { topic: '52 週股價漲跌幅', timeframe: '1Y_1D', unit: '%' }
}

export function factorHistoryQuery(code: FactorHistoryCode): Record<string, string> {
  const { timeframe } = FACTOR_HISTORY[code]
  return { metricCode: code, timeframe, ...(timeframe === '1Y_1D' ? { sampling: 'monthEnd' } : {}), limit: '132' }
}

// 數據中台說月底取樣曾經是新的在前、要改成舊的在前（2026-12-22）：照日期排，不靠回傳的順序
function sorted(response: MetricHistoryResponse | null | undefined): (MetricHistoryEntry & { date: string })[] {
  return (response?.entries ?? [])
    .flatMap(entry => {
      const date = entry.tradeDate ?? entry.yearMonth
      return date ? [{ ...entry, date }] : []
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}

// 圖的標籤寫月份（近N年照日曆算要讀得出月）；頭尾沒有值的月份不畫（還沒掛牌、歷史不夠），中間的留空白
export function factorHistoryEntries(response: MetricHistoryResponse | null | undefined, code: FactorHistoryCode): LineChartEntry[] {
  const entries = sorted(response).map(entry => ({ label: entry.date.slice(0, 7), values: { [code]: { value: entry.value, nullReason: entry.nullReason } } }))
  return trimEmptyEnds(entries, entry => entry.values[code]!.value !== null)
}

// 最新一期：月資料是最近一個月，距 52 週高點是最近一個交易日
export function factorLatest(response: MetricHistoryResponse | null | undefined): (MetricHistoryEntry & { date: string }) | null {
  return sorted(response).at(-1) ?? null
}

const magnitude = (value: number) => formatSignificantDigits(Math.abs(value), 4)

export function factorAnswer(shortName: string, code: FactorHistoryCode, latest: (MetricHistoryEntry & { date: string }) | null): string {
  if (!latest) return ''
  const { value, date } = latest
  if (value === null) return nullValueAnswer(shortName, `${date} `, FACTOR_HISTORY[code].topic, latest.nullReason) ?? ''
  if (code === 'revenueYoy3m') {
    if (value === 0) return `${shortName}截至 ${date} 的近三個月營收合計，跟去年同樣三個月一樣。`
    return `${shortName}截至 ${date} 的近三個月營收合計，比去年同樣三個月${value > 0 ? '多' : '少'} ${magnitude(value)}%。`
  }
  if (code === 'priceReturn52w') {
    if (value === 0) return `${shortName} ${date} 的收盤，跟一年前一樣（只算股價，不含現金股利）。`
    return `${shortName} ${date} 的收盤，比一年前${value > 0 ? '漲' : '跌'} ${magnitude(value)}%（只算股價，不含現金股利）。`
  }
  if (code === 'revenueYoy3mChange3m') {
    if (value === 0) return `${shortName}截至 ${date} 的近三個月累計營收年增率，跟 3 個月前一樣。`
    return `${shortName}截至 ${date} 的近三個月累計營收年增率，比 3 個月前${value > 0 ? '高' : '低'} ${magnitude(value)} 個百分點。`
  }
  if (code === 'sus') {
    if (value === 0) return `${shortName} ${date} 的營收，跟用自己過去規律推估的一樣（標準化未預期營收 0）。`
    return `${shortName} ${date} 的營收，比用自己過去規律推估的${value > 0 ? '高' : '低'} ${magnitude(value)} 個標準差（標準化未預期營收）。`
  }
  if (value === 0) return `${shortName} ${date} 的收盤，就是過去 52 週的最高收盤。`
  return `${shortName} ${date} 的收盤，比過去 52 週的最高收盤低 ${magnitude(value)}%。`
}

// 距 52 週高點這幾年：從哪一年起、離最遠的是哪個月、幾個月底收在 52 週最高收盤（最後一點是最近一個交易日，不是月底，不算進「月底」）
export function distanceHistoryAnswer(entries: LineChartEntry[]): string {
  const points = entries.flatMap(entry => {
    const value = entry.values.distanceFrom52wHigh?.value
    return typeof value === 'number' ? [{ month: entry.label!, value }] : []
  })
  if (points.length < 2) return ''
  const monthEnds = points.slice(0, -1)
  const farthest = points.reduce((best, point) => (point.value < best.value ? point : best))
  const atHigh = monthEnds.filter(point => point.value === 0).length
  const monthText = (month: string) => `${month.slice(0, 4)} 年 ${Number(month.slice(5, 7))} 月`
  return `${points[0]!.month.slice(0, 4)} 年以來，離 52 週高點最遠的是 ${monthText(farthest.month)}的 ${metricCellText({ value: farthest.value, nullReason: null }, '%')}${atHigh ? `；有 ${atHigh} 個月底收在 52 週最高收盤` : ''}。`
}
