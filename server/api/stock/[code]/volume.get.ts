import type { StockVolumePage, VolumeDay } from '#shared/utils/trading-flows'

// GET /api/stock/:code/volume：成交量頁。每日行情讀 10 年，在這裡併成每月日均與月底收盤給圖、最近 10 天給表，瀏覽器不收每天的那一大份。
// 收盤後才更新，快取一小時，最多再用舊的 6 小時
const cachedStockVolume = defineCachedFunction(
  async (symbol: string): Promise<StockVolumePage> => {
    const entries = await dailyRowsBack(
      async query => (await businessFetch<{ entries: VolumeDay[] }>(`/stocks/${symbol}/daily-price-history`, { query })).entries,
      end => `${end.getUTCFullYear() - 10}-01-01`
    )
    const closes = monthCloses(entries)
    return {
      months: reitLiquidityMonths(entries).map(({ month, averageDailyLots }) => ({ month, averageDailyLots, close: closes.get(month) ?? null })),
      recent: recentDays(entries).map(({ tradeDate, close, volume }) => ({ tradeDate, close, volume })),
      averageLots60: averageLots60(entries)
    }
  },
  // 形狀改過（多了每月收盤），快取名稱跟著改
  { name: 'stock-volume-v2', getKey: (symbol: string) => symbol, ...swrCache(HOUR, 6 * HOUR) }
)

export default defineEventHandler(event => cachedStockVolume(requireListedSymbol(event)))
