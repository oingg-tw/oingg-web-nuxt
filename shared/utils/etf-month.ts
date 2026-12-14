// ETF 月底欄位標的月份（2026-12-14）：基金月報的欄位（規模、受益人數、淨申購、報酬率…）是 yearMonth。集保戶數與月增率是集保結算所的
// 統計，跟基金月報誰先公布不一定（9 月那期集保早約 4 天、10 月晚約 5 天，基金後台查的），跟 yearMonth 綁在一起時每個月都會空幾天，
// 所以數據中台讓它帶自己的月份 custodyYearMonth。上游還沒給這個欄位時照舊用 yearMonth（那時集保戶數跟月報同一個月）
export type EtfMonths = { yearMonth?: string | null; custodyYearMonth?: string | null }

export const isEtfCustodyField = (field: string) => field.startsWith('custodyAccountCount')

export const etfFieldMonth = (field: string, months: EtfMonths | null | undefined): string | null =>
  (isEtfCustodyField(field) ? months?.custodyYearMonth ?? months?.yearMonth : months?.yearMonth) ?? null
