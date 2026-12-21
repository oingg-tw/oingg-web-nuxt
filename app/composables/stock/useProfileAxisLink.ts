import type { RadarBreakdown } from '~/utils/six-dimensions'

// 個股輪廓用到這一頁的數字時，頁尾連回去，寫是哪個面向（2026-12-22，#factor-pages）：百分位只在個股輪廓頁，這裡不寫。照這家公司自己的明細，
// 組成換版也跟著換；興櫃、讀不到的沒有這一條。lazy：瀏覽器換頁不等它，頁尾最後才補上。指標頁、月營收年增率、距 52 週高點共用
export function useProfileAxisLink(code: Ref<string>, slug: MaybeRefOrGetter<string>) {
  const { data: radar } = useFetch<RadarBreakdown>(() => `/api/cached/stocks/${code.value}/radar-breakdown`, { key: () => `stock-profile-axis-${code.value}`, watch: [code], lazy: true })
  return computed(() => {
    const axis = axisUsingPage(radar.value, toValue(slug), metricPageSlug)
    return axis ? [{ to: `/stock/${code.value}/six-dimensions`, label: `個股輪廓（${axis}）` }] : []
  })
}
