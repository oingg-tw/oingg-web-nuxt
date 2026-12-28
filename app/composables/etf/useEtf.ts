import type { EtfPageResponse } from '#shared/types/screener-detail'
import type { Stock } from '~/composables/stock/useStocks'

// ETF 個別頁每個面向共用的資料（2026-10-18）：一支 /api/etf/:code（基本資料、配息、填息、每月成交），伺服器端讀，SSR 就有內容。
// 頁面在最上層 await 一次，結果整包交給 EtfPage（同 usePreferredStock）。composable 都在 await 之前呼叫
export async function useEtf() {
  const route = useRoute()
  const code = computed(() => String(route.params.code).toUpperCase())
  const request = useFetch<EtfPageResponse>(() => `/api/etf/${code.value.toLowerCase()}`, { key: () => `etf-page-${code.value}` })
  const { data, pending, error, refresh } = request
  const notFound = computed(() => error.value?.statusCode === 404 || error.value?.statusCode === 400)
  // 404 以外的讀取失敗交給全站彈窗、頁面停在載入中，不掉進「找不到這檔 ETF」
  watchLoadFailure('etf-page', () => (error.value && !notFound.value ? error.value : null), () => refresh())

  const etf = computed(() => data.value?.etf ?? null)
  const values = computed(() => etf.value?.values ?? {})
  const num = (field: string): number | null => (typeof values.value[field] === 'number' ? values.value[field] as number : null)
  const text = (field: string): string | null => (typeof values.value[field] === 'string' ? values.value[field] as string : null)
  // 簡稱是 companyName（ETF 的發行投信是 issuerName）
  // 沒有簡稱（原本 ""、之後 null）就用代號
  // 沒有月報的原因，頁面的答句用（規模、報酬率、費用）；有月報是 null
  const monthlyGap = computed(() => etfMonthlyGap(etf.value?.monthlyReportNullReason))
  const shortName = computed(() => etf.value?.companyName || code.value)
  const stock = computed<Stock | null>(() => (etf.value
    ? {
        code: etf.value.symbol,
        name: shortName.value,
        price: data.value?.quote?.price ?? null,
        change: data.value?.quote?.change ?? null,
        changePercent: data.value?.quote?.changePercent ?? null,
        delisting: etf.value.lastTradeDate ? { status: 'effective', date: etf.value.delistingDate ?? null, lastTradeDate: etf.value.lastTradeDate, market: text('market') } : null,
        issuer: etf.value.issuerCode ? { code: etf.value.issuerCode, name: etf.value.issuerName ?? shortName.value } : null
      }
    : null))

  await request
  return { code, data, pending, error, notFound, etf, values, num, text, stock, shortName, monthlyGap }
}

export type Etf = Awaited<ReturnType<typeof useEtf>>
