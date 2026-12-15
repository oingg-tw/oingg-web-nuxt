// ETF 月底欄位標的月份（2026-12-14）：基金月報的欄位（規模、受益人數、淨申購、報酬率…）是 yearMonth。集保戶數與月增率是集保結算所的
// 統計，跟基金月報誰先公布不一定（9 月那期集保早約 4 天、10 月晚約 5 天，基金後台查的），跟 yearMonth 綁在一起時每個月都會空幾天，
// 所以數據中台讓它帶自己的月份 custodyYearMonth。上游還沒給這個欄位時照舊用 yearMonth（那時集保戶數跟月報同一個月）
export type EtfMonths = { yearMonth?: string | null; custodyYearMonth?: string | null }

export const isEtfCustodyField = (field: string) => field.startsWith('custodyAccountCount')

export const etfFieldMonth = (field: string, months: EtfMonths | null | undefined): string | null =>
  (isEtfCustodyField(field) ? months?.custodyYearMonth ?? months?.yearMonth : months?.yearMonth) ?? null

// 集保戶數逐月（2026-12-15，使用者 12-14「要，請數據中台補集保戶數逐月資料」；業務中台 monthly-history 的 custodyAccountCount，2026-08 起）：
// 新到舊，只列有數字的月份。比上個月只跟前一個日曆月比，中間缺月就是 null。集保可能比基金月報早公布一期，那時月資料還沒有那一列，拿
// /etfs/{代號} 的最新一期補在最前面
export interface EtfCustodyMonth { yearMonth: string; count: number; change: number | null }

const monthIndex = (yearMonth: string) => Number(yearMonth.slice(0, 4)) * 12 + Number(yearMonth.slice(5, 7))

export function etfCustodyMonths(monthly: { yearMonth: string; custodyAccountCount?: number | null }[] | null, latest: { yearMonth: string | null; count: number | null }): EtfCustodyMonth[] {
  const counts = new Map<string, number>()
  for (const row of monthly ?? []) if (row.custodyAccountCount != null) counts.set(row.yearMonth, row.custodyAccountCount)
  if (latest.yearMonth && latest.count !== null && !counts.has(latest.yearMonth)) counts.set(latest.yearMonth, latest.count)
  const months = [...counts].sort(([a], [b]) => (a < b ? 1 : -1))
  return months.map(([yearMonth, count], index) => {
    const before = months[index + 1]
    const adjacent = before !== undefined && before[1] > 0 && monthIndex(yearMonth) - monthIndex(before[0]) === 1
    return { yearMonth, count, change: adjacent ? ((count - before[1]) / before[1]) * 100 : null }
  })
}
