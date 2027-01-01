import type { EtfPriceDay } from '#shared/utils/etf-price'

// GET /api/etf/:code/price：價格走勢頁與速覽卡片。自己一支、不放進 /api/etf/:code：那一包每個面向都帶，十年的股價只有這兩頁要。
// 沒有收盤價的（上游 404）是 null，頁面說沒有；其他失敗照樣丟，交給讀取失敗彈窗
const cachedEtfPrice = defineCachedFunction(
  async (symbol: string): Promise<{ page: EtfPricePage | null }> => ({
    page: await dailyRowsBack(async query => (await businessFetch<{ entries: EtfPriceDay[] }>(`/stocks/${symbol}/daily-price-history`, { query })).entries ?? [], etfPriceFrom)
      .then(etfPricePageOf)
      .catch((error: { statusCode?: number }) => {
        if (error?.statusCode === 404) return null
        throw error
      })
  }),
  { name: 'etf-price', getKey: (symbol: string) => symbol, ...swrCache(HOUR, 6 * HOUR) }
)

export default defineEventHandler(event => cachedEtfPrice(requireEtfSymbol(event)))
