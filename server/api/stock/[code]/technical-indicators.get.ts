import type { TechnicalIndicatorHistory, TechnicalPage } from '#shared/utils/technical-indicators'

// GET /api/stock/:code/technical-indicators：技術指標頁（2026-12-25）。沒有收盤價的（上游 404）是 null，頁面說沒有；其他失敗照樣丟，交給
// 讀取失敗彈窗。快取同均線頁：還原收盤每次除權息都會整條重算
const cachedTechnicalIndicators = defineCachedFunction(
  async (symbol: string): Promise<{ page: TechnicalPage | null }> => ({
    page: await businessFetch<TechnicalIndicatorHistory>(`/stocks/${symbol}/technical-indicator-history`)
      .then(technicalPageOf)
      .catch((error: { statusCode?: number }) => {
        if (error?.statusCode === 404) return null
        throw error
      })
  }),
  { name: 'stock-technical-indicators', getKey: (symbol: string) => symbol, ...swrCache(HOUR, 6 * HOUR) }
)

export default defineEventHandler(event => cachedTechnicalIndicators(requireListedSymbol(event)))
