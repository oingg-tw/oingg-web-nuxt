import type { VolumeMonth } from '#shared/utils/technical-indicators'

// 每個月最後一個交易日的還原收盤價（2026-12-25）：技術面的圖上面都放股價，月資料的那幾張讀成交量頁那支端點的小份，同一頁不重複讀。
// 讀不到時圖只剩指標那一格，交給讀取失敗提示重讀
export function useMonthCloses(code: MaybeRefOrGetter<string>) {
  const { data, error, refresh } = useLazyFetch<Pick<VolumeMonth, 'month' | 'close'>[]>(() => `/api/stock/${toValue(code)}/volume`, { query: { part: 'closes' }, key: () => `stock-month-closes-${toValue(code)}` })
  watchLoadFailure(() => `stock-month-closes:${toValue(code)}`, () => (error.value?.statusCode === 404 ? null : error.value), refresh, { scope: 'section' })
  return computed(() => new Map(data.value?.map(month => [month.month, month.close])))
}
