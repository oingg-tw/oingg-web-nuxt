import type { AuditOpinions } from '~/utils/audit-opinion'
import type { Delisting, TradingHalt, TradingStatuses } from '~/utils/trading-halt'

// GET /stocks/{symbol} — 業務中台's real quote endpoint (confirmed live 2026-09-14 by reading
// 業務中台's stock OpenAPI (then oingg-bff-ts's stock.openapi.ts) directly, after a reported "打2330出404" bug:
// this composable used to call a `/stocks/{symbol}/summary` path with a combined price/valuation/
// marketCap shape that was never real — invented while writing this composable rather than
// verified against 業務中台's own schema first, the exact mistake this app's own conventions say to
// avoid (see the ecosystem reference guide's "don't invent field/metric keys, ever"). The real
// endpoint has no `/summary` suffix, no marketCap section at all, and price only ever carries
// `close` — no volume, no change amount/percent (useStockDetailSummary derives those for real
// from the recent daily closes instead of assuming this endpoint has them).
export interface StockSummaryPrice {
  tradeDate: string
  close: number
}

export interface StockSummaryValuation {
  tradeDate: string
  peRatio: number | null
  pbRatio: number | null
  dividendYield: number | null
  // 自算殖利率的資料日（最近一筆有成交的收盤日），可能比 tradeDate 早
  dividendYieldDate: string
}

export interface StockSummary {
  symbol: string
  price: StockSummaryPrice | null
  valuation: StockSummaryValuation | null
  // 停止買賣與下市（2026-10-22 請 業務中台／analysis-ts 在這支帶出，形狀同 GET /stocks 每一列）；沒有是 null
  tradingHalt: TradingHalt | null
  delisting: Delisting | null
  // 處置、可能達處置、注意股票、全額交割（2026-11-24，app/utils/trading-halt.ts 的 tradingStatusTexts）；上游還沒帶時四個都是 null
  tradingStatuses: TradingStatuses
  // 會計師查核（核閱）意見（2026-11-22，app/utils/audit-opinion.ts）：摘要卡的示警與基本資料頁那一段都讀這一份；ETF、查不到是 null
  auditOpinions: AuditOpinions | null
}

interface RawStockQuote {
  symbol: string
  // 最新交易日那天的收盤（那天沒成交是 null）。2026-11-16 詞彙檢核 X1 前叫 close／tradeDate；之後 close 會改指「最近有成交的」，所以讀 dayClose
  price: { dayCloseTradeDate: string; dayClose: number | null } | null
  // liveCashDividendYield／…TradeDate：analysis-ts 4532d48e 的 quote 加、業務中台照轉。本益比、淨值比自算與交易所分開給（X9，原本合在 peRatio／pbRatio）
  valuation: { tradeDate: string; livePeRatio: number | null; exchangePeRatio: number | null; livePbRatio: number | null; exchangePbRatio: number | null; liveCashDividendYield?: number | null; liveCashDividendYieldTradeDate?: string | null } | null
  tradingHalt?: TradingHalt | null
  delisting?: Delisting | null
  attention?: TradingStatuses['attention']
  nearDispositionThreshold?: TradingStatuses['nearDispositionThreshold']
  disposition?: TradingStatuses['disposition']
  alteredTradingMethod?: TradingStatuses['alteredTradingMethod']
}

// Returns null on any failure (unreachable backend, 404 for a symbol with no quote data) rather
// than fabricating numbers — same "optimistic fetch, graceful empty" contract as every other
// per-symbol composable in this app. `price` resolves to null both when 業務中台's own price
// section is null AND when its `close` string fails to parse — either way there's no usable quote.
//
// Fetched through this app's own cached passthrough（/api/cached, server/api/cached/[...path].get.ts）
// since 2026-09-19: the same 業務中台 path and shape, but a warm render costs 業務中台 nothing and the
// browser never calls 業務中台 directly.
export function useStockSummary(symbol: Ref<string | undefined>) {
  return useAsyncData<StockSummary | null>(
    () => `stock-summary-${symbol.value ?? 'none'}`,
    async () => {
      const current = symbol.value
      if (!current) return null

      try {
        // 會計師意見跟報價一起讀，示警跟停止買賣同一次出現，不會晚一步把下面推動。只有公司有（ETF 是 0 開頭）；讀不到不擋報價
        const [raw, auditOpinions] = await Promise.all([
          apiFetch<RawStockQuote>(`/stocks/${current}`, { baseURL: BUSINESS_CACHED_BASE }),
          /^[1-9]\d{3}$/.test(current) ? apiFetch<AuditOpinions>(`/stocks/${current}/audit-opinions`, { baseURL: BUSINESS_CACHED_BASE }).catch(() => null) : null
        ])
        const close = raw.price?.dayClose ?? null
        return {
          symbol: raw.symbol,
          price: raw.price && close !== null ? { tradeDate: raw.price.dayCloseTradeDate, close } : null,
          valuation: raw.valuation
            ? {
                tradeDate: raw.valuation.tradeDate,
                // 自算的有值用自算，沒有用交易所的：跟業務中台原本合成的 peRatio／pbRatio 同一個規則
                peRatio: raw.valuation.livePeRatio ?? raw.valuation.exchangePeRatio,
                pbRatio: raw.valuation.livePbRatio ?? raw.valuation.exchangePbRatio,
                // 自算的現金殖利率（2026-10-25，同篩選、排行與配股配息頁的圖）。交易所的 dividendYield 不讀：股票股利按面額算進去，
                // 3040 會寫 11.78%、圖上卻是 0。上游還沒帶這一欄時是 null，殖利率那半句就不出現，不拿交易所值補
                dividendYield: raw.valuation.liveCashDividendYield ?? null,
                dividendYieldDate: raw.valuation.liveCashDividendYieldTradeDate ?? raw.valuation.tradeDate
              }
            : null,
          tradingHalt: raw.tradingHalt ?? null,
          delisting: raw.delisting ?? null,
          tradingStatuses: { attention: raw.attention ?? null, nearDispositionThreshold: raw.nearDispositionThreshold ?? null, disposition: raw.disposition ?? null, alteredTradingMethod: raw.alteredTradingMethod ?? null },
          auditOpinions
        }
      } catch (error) {
        devWarn('stock-summary', `GET /api/cached/stocks/${current} unavailable`, error)
        return null
      }
    },
    { watch: [symbol] }
  )
}
