import type { StatementPeriod, StatementType } from '#shared/types/financial-statement'
import type { MetricProvenanceEntry } from '#shared/types/metric-provenance'

// 「跳到這個數字來自的財報那一列」（2026-09-10，數字可回溯到原始申報資料）：指標頁的計算依據（StockMetricProvenanceSection）把要看的那一列放
// 進來再換頁，三大財務報表頁（financial-statements.vue）一開就取走，直接讀那一期。原本先寫進共用的期別選單，換頁後選單又被種成最新一期，
// 按哪一期都跳到最新一期（2026-09-19 壞的，2026-12-15 才發現；check-stock-pages 按一次量）
export function useStatementRowFocus() {
  return useState<{ statementType: StatementType; rowKey: string; period: StatementPeriod } | null>('statement-row-focus', () => null)
}

// **守衛的條件必須跟呼叫端模板的 v-if 一字不差**：模板決定「這一列能不能按」、這裡決定「按了
// 做什麼」，兩邊都得成立。上游 2026-09-28 讓「這一期沒有對應欄位」變成一個可表達的狀態
// （fieldKey 給 null），所以會走到這個 return 的列變多了。
// fullYear：年度指標的那幾筆是整年的金額（「114 年全年」），要開全年的報表，不是第 4 季單季那一份
export function openProvenanceEntry(entry: MetricProvenanceEntry, fullYear: boolean) {
  if (entry.type !== 'statementField' || !entry.statementType || !entry.fieldKey || entry.fiscalYear === null) return
  useStatementRowFocus().value = { statementType: entry.statementType, rowKey: entry.fieldKey, period: { year: entry.fiscalYear, quarter: entry.fiscalQuarter!, fullYear } }
  return navigateTo(`/stock/${useRoute().params.code}/financial-statements`)
}
