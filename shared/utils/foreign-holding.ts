import type { ForeignHolding } from '#shared/types/screener-detail'

// 每月月底加最近幾天的外資持股比率併成每月最後一天。三個月變化是型錄在某一天算的，答句的比率取同一天，兩個數字才對得起來；
// 那一天不在清單裡（或沒有變化可寫）就用最新一天、不寫變化
export function foreignHoldingOf(entries: { tradeDate: string; sharesHeldPct: number | null }[], change?: { value: number | null; knowledgeDate: string | null } | null): ForeignHolding | null {
  const days = entries.flatMap(day => (day.sharesHeldPct === null ? [] : [{ date: day.tradeDate, pct: day.sharesHeldPct }])).sort((a, b) => a.date.localeCompare(b.date))
  const latest = days.at(-1)
  if (!latest) return null
  const compared = typeof change?.value === 'number' ? days.find(day => day.date === change.knowledgeDate) : undefined
  const months = [...new Map(days.map(day => [day.date.slice(0, 7), day.pct]))].map(([month, pct]) => ({ month, pct }))
  return { ...(compared ?? latest), change: compared ? change!.value : null, months }
}
