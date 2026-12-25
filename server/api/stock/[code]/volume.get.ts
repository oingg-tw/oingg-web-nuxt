import type { TechnicalIndicatorHistory } from '#shared/utils/technical-indicators'
import type { StockVolumePage, VolumeDay } from '#shared/utils/trading-flows'

// GET /api/stock/:code/volume：成交量頁。圖讀數據中台換算過的成交量與均量線（跟技術指標頁同一支），表讀每日行情的原數字。收盤後才更新，
// 快取一小時，最多再用舊的 6 小時。?part=closes 只給每月收盤：技術面其他幾張圖的上面那格（useMonthCloses），不必跟著下載每天的量。不是普通股、沒有收盤價的上游回 404，照樣丟
const cachedStockVolume = defineCachedFunction(
  async (symbol: string): Promise<StockVolumePage> => {
    const [history, prices] = await Promise.all([
      businessFetch<TechnicalIndicatorHistory>(`/stocks/${symbol}/technical-indicator-history`),
      businessFetch<{ entries: VolumeDay[] }>(`/stocks/${symbol}/daily-price-history`, { query: { limit: 10 } })
    ])
    const { days, months } = volumeSeriesOf(history)
    const turnover = new Map(days.map(day => [day.date, day.turnoverRate]))
    return { days, months, recent: recentDays(prices.entries).map(({ tradeDate, close, volume }) => ({ tradeDate, close, volume, turnoverRate: turnover.get(tradeDate) ?? null })) }
  },
  { name: 'stock-volume-v3', getKey: (symbol: string) => symbol, ...swrCache(HOUR, 6 * HOUR) }
)

export default defineEventHandler(async (event) => {
  const page = await cachedStockVolume(requireListedSymbol(event))
  return getQuery(event).part === 'closes' ? page.months.map(({ month, close }) => ({ month, close })) : page
})
