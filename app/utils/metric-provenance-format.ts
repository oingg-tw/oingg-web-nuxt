import type { StatementType } from '#shared/types/financial-statement'
import type { MetricProvenanceEntry } from '#shared/types/metric-provenance'
// 溯源 entry 的數值格式化，**一份**。2026-10-01 抽出來的原因是它原本有三份一模一樣的拷貝
// （StockMetricProvenanceSection，以及已刪的 StockGuruBadgeDialog、StockHistoricalStatisticsTable），
// 而三份都有同一個 1000 倍的錯誤——我先在其中一份修好，另外兩份還是錯的。一個共用函式裡的
// 修正比三個呼叫端各修一次小，而且下一個顯示溯源的地方不會再生出第四份。
//
// 錯在哪裡：報表欄位的數字是**新台幣千元**（shared/types/financial-statement.ts 自己的註解，
// /financial-statements 那一頁也是這樣標的），而原本整欄直接丟給 formatSignificantDigits——
// 台積電單季淨利 452,301,407 千元於是顯示成「4.523億」，少了 1000 倍。
//
// 怎麼確認不是猜的：同一包 provenance 裡 四季淨利合計 × 1000 ÷ 流通股數 = 86.2 元，剛好是台積電
// 的近四季每股盈餘；不乘 1000 的話是 0.0862。上游自己的 methodologyNote 也寫著
// 「淨值×1000(千元換元)/流通股數」。
//
// 三種列三種刻度：報表欄位是千元、每股盈餘那兩個欄位本來就是元（PER_SHARE_KEYS 已經有這份清單，
// 財報三表的表格在用同一個）、`type: 'other'`（股數、收盤價、市場快照）是絕對值。
//
// other 的金額一律是元：2026-11-27 起數據中台的 openapi 也這樣寫（「statementField 的金額照財報千元（每股欄位是元）；other 的金額
// 一律是元」）。在那之前有幾類 other 把千元原樣送出來（各種平均、月營收、特別股清償金額與股利、銀行損益明細），照這裡的規則顯示就少
// 1000 倍：技嘉的平均總資產寫 2.385 億、平均存貨寫 1.267 億，上面逐季列的卻是一兩千億。那次改的是資料，不是這裡；哪天 other 的金額
// 又跟上面的報表數字差一千倍，先查上游，不要在這裡猜哪幾筆是千元（股數與金額從數字分不出來）。
//
// **不要寫成「statementField 一律千元」**：上游 2026-10-01 明確說了那條規則不成立——
// financial-statement 的慣例是「金額千元、但每股欄位本身是元」，所以判斷必須看 fieldKey。
function provenanceScale(item: MetricProvenanceEntry): number {
  if (item.type !== 'statementField') return 1
  return item.fieldKey && PER_SHARE_KEYS.has(item.fieldKey) ? 1 : 1000
}

// 公司在第二、三季的財報重編過今年前面的季時，近四季用重編後的數字（申報的年初至今減今年其他季），role 寫「115 年第 1 季重編後」；那一季自己的
// 報表照舊是原本申報的數字（2026-12-16，數據中台）。「重編後」「下半年」這兩個詞是跟數據中台講好的，要改會先說
const isRestated = (item: MetricProvenanceEntry) => item.role.includes('重編後')

// 這一列能不能點開那一期的報表，模板與 openProvenanceEntry 都讀這一支。這一期沒有對應欄位的（上游給 fieldKey null）不能點；重編過的季也不能，
// 點開看到的是另一個數字
// 「前 3 季累計」的也不能（每股盈餘的近四季＝去年年報＋今年累計−去年同期累計）：報表頁給的是單季，沒有那個累計數
export function opensStatement(item: MetricProvenanceEntry): item is MetricProvenanceEntry & { statementType: StatementType; fieldKey: string; fiscalYear: number } {
  return item.type === 'statementField' && !!item.statementType && !!item.fieldKey && item.fiscalYear !== null && !isRestated(item) && !item.role.includes('累計')
}

// 開全年那一份報表：年度的指標，以及近四季裡取自去年年報的那一筆（2026-12-22：每股盈餘的「2025 年年報」原本開到第 4 季單季，找不到那個數字）
export const opensFullYear = (item: MetricProvenanceEntry, annual: boolean) => annual || item.role.includes('年報')

export function provenanceSourceText(item: MetricProvenanceEntry): string {
  if (item.type !== 'statementField' || !item.statementType) return item.sourceDescription ?? '－'
  const label = STATEMENT_DEFINITIONS.find(definition => definition.key === item.statementType)?.label ?? item.statementType
  if (isRestated(item)) return `${label}（年初至今減其他季）`
  // 只申報半年報與年報的公司，下半年是減出來的，點進去看到的是全年那一份（2026-12-15）
  return item.role.includes('下半年') ? `${label}（全年減上半年）` : label
}

// 期別那一格：算出來的列（平均值）與市場資料沒有期別，寫「－」；只有年度的寫「2025 年」（全站年度的寫法）
export function formatProvenancePeriod(fiscalYear: number | null | undefined, fiscalQuarter: number | null | undefined): string {
  if (fiscalYear == null) return '－'
  return fiscalQuarter == null ? `${fiscalYear} 年` : `${fiscalYear} Q${fiscalQuarter}`
}

// 同一個項目的好幾期歸成一組（2026-12-22，使用者的表格設計：「識別內容不夠清楚」）：role 每一列都寫全名加季別（近四季營收（2025 年第 4 季）、
// 近四季毛利（2025 年第 4 季）…交錯著列），九列長得一樣。拿掉季別就是項目，同一個項目兩期以上收成一組，底下只寫季別；項目照第一次出現的順序。
// 分不出是哪一期的（同一年配了四次股利，四列的文字與期別都一樣）不收，照舊一列一列寫
const ROLE_PERIOD = /\d{3,4} 年(?:第 \d 季|上半年|下半年)(?:重編後)?/
export interface ProvenanceGroup { topic: string | null; rows: { item: MetricProvenanceEntry; label: string }[] }
export function provenanceGroups(entries: MetricProvenanceEntry[], annual = false): ProvenanceGroup[] {
  const topicOf = (item: MetricProvenanceEntry) => {
    if (item.fiscalYear === null || !ROLE_PERIOD.test(item.role)) return null
    return item.role.replace(ROLE_PERIOD, '').replace('（，', '（').replace('（）', '').trim()
  }
  const periodOf = (item: MetricProvenanceEntry) => {
    const half = item.role.match(/[上下]半年/)?.[0]
    return `${half ? `${item.fiscalYear} 年${half}` : formatProvenancePeriod(item.fiscalYear, annual ? null : item.fiscalQuarter)}${isRestated(item) ? '（重編後）' : ''}`
  }
  const groups: ProvenanceGroup[] = []
  for (const item of entries) {
    const topic = topicOf(item)
    const group = topic && groups.find(candidate => candidate.topic === topic)
    if (group) group.rows.push({ item, label: periodOf(item) })
    else groups.push({ topic, rows: [{ item, label: topic ? periodOf(item) : item.role }] })
  }
  return groups.flatMap((group) => {
    const labels = group.rows.map(row => row.label)
    return group.topic && labels.length > 1 && new Set(labels).size === labels.length ? [group] : group.rows.map(({ item }) => ({ topic: null, rows: [{ item, label: item.role }] }))
  })
}

// 沒有數值寫「－」，不是 0（2026-10-21：6741 那幾季財報根本沒有存貨科目，計算過程原本寫存貨 0）
// 一百萬以下寫完整的數字、最多兩位小數（不到 1 的四位）：讀者會拿這些數字驗算，四位有效數字把兩條均線都取成整數，相減就對不上結果，
// 融資餘額 27,988 張也寫成 2.799萬（2026-12-25）
export function formatProvenanceValue(item: MetricProvenanceEntry): string {
  if (item.value === null) return '－'
  const value = item.value * provenanceScale(item)
  return Math.abs(value) >= 1e6 ? formatSignificantDigits(value, 4) : groupThousands(Number(value.toFixed(Math.abs(value) < 1 ? 4 : 2)))
}
