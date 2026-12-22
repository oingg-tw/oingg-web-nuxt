import type { MovingAverageHistory, MovingAveragePage } from '#shared/utils/moving-averages'

// GET /api/stock/:code/moving-averages：均線頁（2026-12-23）。沒有收盤價的（上游 404）是 null，頁面說沒有；其他失敗照樣丟，交給讀取失敗
// 彈窗。還原收盤每次除權息都會整條重算，所以快取一小時、最多再用舊的 6 小時
const cachedMovingAverages = defineCachedFunction(
  async (symbol: string): Promise<{ page: MovingAveragePage | null }> => ({
    page: await businessFetch<MovingAverageHistory>(`/stocks/${symbol}/moving-average-history`)
      .then(movingAveragePageOf)
      .catch((error: { statusCode?: number }) => {
        if (error?.statusCode === 404) return null
        throw error
      })
  }),
  { name: 'stock-moving-averages', getKey: (symbol: string) => symbol, ...swrCache(HOUR, 6 * HOUR) }
)

export default defineEventHandler(event => cachedMovingAverages(requireListedSymbol(event)))
