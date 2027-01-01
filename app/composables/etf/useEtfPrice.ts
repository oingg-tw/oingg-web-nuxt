// ETF 的價格走勢（/api/etf/:code/price）：價格走勢頁與速覽共用，在 SSR 就有內容。跟 useEtf 一起 Promise.all，composable 都在 await 之前呼叫
export async function useEtfPrice() {
  const route = useRoute()
  const code = computed(() => String(route.params.code).toLowerCase())
  const request = useFetch<{ page: EtfPricePage | null }>(() => `/api/etf/${code.value}/price`, { key: () => `etf-price-${code.value}` })
  const { data, error, refresh } = request
  watchLoadFailure('etf-price', () => error.value, () => refresh())
  await request
  return { page: computed(() => data.value?.page ?? null), error }
}
