import type { DividendHistoryResponse } from '#shared/types/dividend-history'
import type { EtfDistributions, EtfPageResponse } from '#shared/types/screener-detail'

// GET /api/etf/:code — ETF 個別頁（/etf/{代號} 底下每個面向共用，2026-10-15；10-18 從 /screener/etf 搬來並拆成面向）在伺服器端要的一切：
// 基本資料、最新收盤價、配息紀錄，以及從日線算的填息與每月成交。代號大小寫都收（網址是小寫，業務中台 要大寫）。基本資料讀不到就是這檔
// 不存在（404），其餘讀不到只是那一段沒有資料。
// 填息沿用個股的 computeDividendFills：ETF 的配息就是現金、沒有股票股利，轉成同一個形狀
const asDividendHistory = (distributions: EtfDistributions | null): DividendHistoryResponse | null => (distributions
  ? { entries: [{ events: distributions.entries.flatMap(event => (event.distributionPerUnit === null ? [] : [{ exDividendDate: event.exDividendDate, cashDividend: event.distributionPerUnit, stockDividend: null }])) }] } as DividendHistoryResponse
  : null)

export default defineEventHandler(async (event): Promise<EtfPageResponse> => {
  const code = requireEtfSymbol(event)
  const [etf, distributions, quote, daily, monthly, premium, holders, yieldHistory] = await Promise.all([
    cachedEtf(code).catch((error: { statusCode?: number }) => {
      if (error?.statusCode === 404) throw createError({ statusCode: 404, statusMessage: 'unknown ETF' })
      throw error
    }),
    settle(cachedEtfDistributions(code)),
    settle(cachedLatestClose(code)),
    settle(cachedDailyPrices(code)),
    settle(cachedEtfMonthlyHistory(code)),
    settle(cachedEtfPremiumMonths(code)),
    settle(cachedShareholdingDistribution(code)),
    settle(cachedEtfDistributionYieldHistory(code))
  ])
  // 公會獨有的欄位不送到瀏覽器（SITCA_ONLY_ETF_FIELDS）：在這裡拿掉，快取裡存著的舊值也一起擋
  return {
    etf: { ...etf, values: withoutSitcaOnly(etf.values) },
    distributions,
    quote,
    fills: daily?.length ? computeDividendFills(asDividendHistory(distributions), daily) : null,
    liquidity: daily?.length ? reitLiquidityMonths(daily) : null,
    monthly: monthly?.length ? monthly.map(withoutSitcaOnly) : null,
    premium: premium?.length ? premium : null,
    holders: holders?.weeks.length ? holders : null,
    yieldHistory: yieldHistory?.length ? yieldHistory : null
  }
})
