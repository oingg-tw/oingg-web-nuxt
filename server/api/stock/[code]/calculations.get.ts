import type { ScreenerCellValue, StockCalculation } from '#shared/types/stock-calculation'

// GET /api/stock/:code/calculations?page=<slug>：那一頁「數字怎麼算出來的」要列的數字（2026-12-25，StockCalculations）。只有名稱與最新的值，計算過程點開才讀
// （/api/cached 的 metric-provenance）。沒有值的不列：頁面自己會說為什麼
const cachedCalculations = defineCachedFunction(
  async (symbol: string, slug: string): Promise<StockCalculation[]> => {
    const support = await getMetricSupport()
    const items = pageCalculations(slug, support)
    if (!items.length) return []
    const field = (code: string, timeframe: string) => `${code}.${timeframe}`
    const response = await businessFetch<{ entries: { values: Record<string, ScreenerCellValue | undefined> }[] }>('/screener/values', {
      method: 'POST',
      body: { symbols: [symbol], columns: items.flatMap(item => item.codes.map(code => ({ field: field(code, item.timeframe) }))) }
    })
    const values = response.entries[0]?.values ?? {}
    return items.flatMap((item) => {
      const cells = item.codes.map(code => values[field(code, item.timeframe)])
      if (cells.some(cell => cell?.value == null)) return []
      const { name, unit, options } = support[item.code]!
      const lead = values[field(item.code, item.timeframe)]!
      return [{
        code: item.code, timeframe: item.timeframe, label: item.label ?? name, unit, ...(options ? { options } : {}),
        values: cells.map(cell => cell!.value!), leadValue: lead.value!, ...(lead.isLowerBound ? { isLowerBound: true } : {}),
        fiscalYear: lead.fiscalYear ?? null, fiscalQuarter: lead.fiscalQuarter ?? null, yearMonth: lead.yearMonth ?? null
      }]
    })
  },
  { name: 'stock-calculations', getKey: (symbol: string, slug: string) => `${symbol}:${slug}`, ...swrCache(HOUR, 6 * HOUR) }
)

export default defineEventHandler((event) => {
  const slug = String(getQuery(event).page ?? '')
  return hasPageCalculations(slug) ? cachedCalculations(requireListedSymbol(event), slug) : []
})
