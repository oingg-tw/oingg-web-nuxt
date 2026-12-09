import type { LearnRealCell, LearnRealRow } from '#shared/utils/learn-lessons'
import type { MetricsHistoryEntry } from '#shared/types/metrics-history'
import type { StockDividendYieldHistoryResponse } from '#shared/types/stock-dividend-yield-history'
import type { StockMonthlyRevenuePageResponse } from '#shared/types/stock-monthly-revenue-page'

// GET /api/learn/real/:lesson/:code — 新手專區「換成真的公司」那一頁（2026-12-05，使用者走過一遍之後：小結直接跳到指標頁，第一句就是
// 課程沒教的「單季」，一堂教三、四個名詞也只連到一個）。這堂課要對照的名詞（realRows），這家公司各自的最新數字，一次讀好。
// 數字跟個股頁同一個來源、同一份快取：指標讀 metrics-history 那一頁預設的期別，本益比與股價淨值比讀河流圖的最後一點（那兩頁開頭寫的
// 數字），現金殖利率讀配股配息頁那一支。最新一期沒有數字時往前找有數字的那一期；都沒有才回原因。
// 回應跟 realRows 同一個順序。讀不到上游就整支失敗，頁面交給全站的讀取失敗提示（不寫成「沒有」）
const monthDay = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`

function periodOf(entry: MetricsHistoryEntry, timeframe: 'Q' | 'TTM' | 'FY'): string {
  if (timeframe === 'TTM') return '近四季'
  return timeframe === 'FY' || !entry.fiscalQuarter ? `${entry.fiscalYear} 年` : `${entry.fiscalYear} 第 ${entry.fiscalQuarter} 季`
}

export default defineEventHandler(async (event): Promise<{ cells: LearnRealCell[] }> => {
  const code = requireListedSymbol(event)
  const rows: LearnRealRow[] | undefined = findLearnLesson(getRouterParam(event, 'lesson') ?? '')?.recap?.realRows
  if (!rows) throw createError({ statusCode: 404, statusMessage: 'unknown lesson' })

  // 同一種期別的指標一次讀；每種期別讀最近 4 期，最新一期還沒申報時往前看
  const timeframes = [...new Set(rows.flatMap(row => ('metric' in row.source ? [row.source.timeframe] : [])))]
  const histories = new Map(await Promise.all(timeframes.map(async (timeframe) => {
    const codes = rows.flatMap(row => ('metric' in row.source && row.source.timeframe === timeframe ? [row.source.metric] : []))
    return [timeframe, (await cachedMetricsHistory(code, timeframe, codes, 4)).entries] as const
  })))

  const cells = await Promise.all(rows.map(async ({ source }): Promise<LearnRealCell> => {
    if ('metric' in source) {
      const entries = histories.get(source.timeframe) ?? []
      const entry = entries.findLast(item => typeof item.values[source.metric]?.value === 'number') ?? entries.at(-1)
      const point = entry?.values[source.metric]
      return { value: point?.value ?? null, nullReason: point?.nullReason ?? null, period: entry && point?.value != null ? periodOf(entry, source.timeframe) : null }
    }
    if ('river' in source) {
      const latest = (await riverLatestOf(code, source.river, true))?.[source.timeframe]
      if (latest && 'ratio' in latest) return { value: latest.ratio, nullReason: null, period: `${monthDay(latest.tradeDate)} 收盤` }
      return { value: null, nullReason: latest?.nullReason ?? null, period: null }
    }
    // 月營收年增率（第 7 堂）：月營收頁最新一個有數字的月份
    if ('monthlyRevenue' in source) {
      const response = await event.$fetch<StockMonthlyRevenuePageResponse>(`/api/stock/${code}/monthly-revenue`)
      const entries = [...(response.entries ?? [])].sort((a, b) => a.yearMonth.localeCompare(b.yearMonth))
      const entry = entries.findLast(item => typeof item.yoyChangePct === 'number') ?? entries.at(-1)
      const value = entry?.yoyChangePct ?? null
      return { value, nullReason: entry?.yoyChangePctNullReason ?? null, period: entry && value !== null ? `${entry.yearMonth.slice(0, 4)} 年 ${Number(entry.yearMonth.slice(5, 7))} 月` : null }
    }
    const history = await event.$fetch<StockDividendYieldHistoryResponse>(`/api/stock/${code}/dividend-yield-history`)
    const point = history.entries?.at(-1)
    return { value: point?.value ?? null, nullReason: point?.nullReason ?? null, period: point && point.value !== null ? monthDay(point.tradeDate) : null }
  }))
  return { cells }
})
