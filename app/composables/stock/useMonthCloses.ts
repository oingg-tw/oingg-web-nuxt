import type { StockVolumePage } from '#shared/utils/trading-flows'

// 每個月最後一個交易日的還原收盤價（2026-12-25）：技術面的圖上面都放股價，月資料的那幾張讀成交量頁同一份回應，同一頁不重複讀。
// 讀不到時圖只剩指標那一格，交給讀取失敗提示重讀
export function useMonthCloses(code: MaybeRefOrGetter<string>) {
  const { data, error, refresh } = useLazyFetch<StockVolumePage>(() => `/api/stock/${toValue(code)}/volume`, { key: () => `stock-volume-${toValue(code)}` })
  watchLoadFailure(() => `stock-volume:${toValue(code)}`, () => (error.value?.statusCode === 404 ? null : error.value), refresh, { scope: 'section' })
  return computed(() => new Map(data.value?.months.map(month => [month.month, month.close])))
}
