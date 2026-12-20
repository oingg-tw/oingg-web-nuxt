// 應收帳款帳齡（數據中台 B 批第 7 項，2026-11-22；設計 https://claude.ai/artifact/BffXAybhLkibJSNAcRTDkz 的 7）：財報附註把應收帳款依逾期多久
// 分段。數據中台把申報的分段歸到五個標準段（group），跨好幾段的（2330「逾期 31 天以上」、2317「90 天內」）group 是 null，照它自己的分段畫。
// 逾期占比＝逾期 ÷（未逾期＋逾期），個別評估兩邊都不算；發票日（立帳日）起算的公司寫「帳齡 N 天」、不算逾期占比。照 IFRS 9 信用風險階段
// 揭露的（2026-11-24 數據中台公式第 2 版：2201、9941、6958 的「12 個月預期信用損失」「信用風險已顯著增加」）也沒有逾期占比。金額千元。
// 被 scripts/check-receivables-aging.mjs 直接 import，所以零 import（金額的格式由呼叫端傳進來）
export interface AgingBucket {
  // 申報原文（「未 逾 期」「逾期30天內」）
  label: string
  // not_overdue、overdue、invoice_age、credit_stage、individual、other、unknown
  kind: string
  fromDays: number | null
  // null＝以上
  toDays: number | null
  amount: number | null
  // not_overdue、overdue_1_30、overdue_31_90、overdue_91_180、overdue_181_plus；跨段與非逾期類是 null
  group: string | null
}

export interface AgingPeriod {
  fiscalYear: number
  fiscalQuarter: number | null
  // overdue、overdue_only、invoice_age、credit_stage、unparsed、all_not_overdue_stated（isAllNotOverdueStated）；null＝那一季沒有帳齡表（2018 的空季，not_in_filing_format，業務中台 917b607 起可以是 null）
  agingBasis: string | null
  total: number | null
  overdueRatio: number | null
  overdueRatioNullReason: string | null
  // 負的（備抵損失）
  allowance: number | null
  // 分段涵蓋全部應收帳款嗎（數據中台 196f9631，2026-12-20）：只列逾期（overdue_only）與只揭露一部分天期的發票日口徑是 false；沒有分段的季是 null
  coversAllReceivables: boolean | null
  buckets: AgingBucket[]
}

export interface ReceivablesAging {
  symbol: string
  // 新到舊；在名單但沒有帳齡附註（銀行、金控）是 []
  periods: AgingPeriod[]
}

const GROUPS: Record<string, { name: string; from: number }> = {
  not_overdue: { name: '未逾期', from: -1 },
  overdue_1_30: { name: '逾期 1～30 天', from: 1 },
  overdue_31_90: { name: '逾期 31～90 天', from: 31 },
  overdue_91_180: { name: '逾期 91～180 天', from: 91 },
  overdue_181_plus: { name: '逾期 181 天以上', from: 181 }
}
const KIND_ORDER: Record<string, number> = { not_overdue: 0, overdue: 1, invoice_age: 2, credit_stage: 3, individual: 4, other: 5, unknown: 6 }

// 表格照申報的分段列：拿掉原文裡的空白（台積電寫「未 逾 期」），「~」統一成「～」；逾期的沒寫「逾期」、發票日口徑沒寫「帳齡」的補上，免得「90天內」讀不出是什麼
export function agingRowLabel(bucket: AgingBucket): string {
  const label = bucket.label.replace(/\s+/g, '').replaceAll('~', '～')
  if (bucket.kind === 'not_overdue') return '未逾期'
  if (bucket.kind === 'overdue' && !label.includes('逾期')) return `逾期 ${label}`
  if (bucket.kind === 'invoice_age' && !label.includes('帳齡')) return `帳齡 ${label}`
  return label
}

// 圖上的一層：落在標準段的用標準段的名字（同一段的幾列加總）；跨段的逾期與發票日口徑照天數寫，同一段各季的寫法不同才不會變成好幾層
//（2026-12-15：1104 的「31天~60天」「31天～60天」「31-60天」是三層，近 5 年 21 層配 9 個顏色）。沒有天數的照申報的分段
export function agingLayerName(bucket: AgingBucket): string {
  const standard = GROUPS[bucket.group ?? '']
  if (standard) return standard.name
  const prefix = bucket.kind === 'overdue' ? '逾期' : bucket.kind === 'invoice_age' ? '帳齡' : null
  if (!prefix || bucket.fromDays === null) return agingRowLabel(bucket)
  return bucket.toDays === null ? `${prefix} ${bucket.fromDays} 天以上` : `${prefix} ${bucket.fromDays}～${bucket.toDays} 天`
}

// 沒有天數的（只寫「逾期90天」，分不出以內還是以上；信用風險階段）排在同類的最後，同類之間照申報的順序
const sortKey = (bucket: AgingBucket): [number, number] => [KIND_ORDER[bucket.kind] ?? 9, GROUPS[bucket.group ?? '']?.from ?? bucket.fromDays ?? Infinity]

// 圖上各層的順序：未逾期、逾期（由短到長）、帳齡、信用風險階段、個別評估、其他；順序固定，顏色跟著層走。kinds 只取那幾類（逾期圖只要 overdue）
export function agingLayerNames(periods: AgingPeriod[], kinds?: string[]): string[] {
  const keys = new Map<string, [number, number]>()
  for (const bucket of periods.flatMap(period => period.buckets).filter(bucket => !kinds || kinds.includes(bucket.kind))) {
    const name = agingLayerName(bucket)
    if (!keys.has(name)) keys.set(name, sortKey(bucket))
  }
  return [...keys].sort(([, a], [, b]) => a[0] - b[0] || a[1] - b[1]).map(([name]) => name)
}

// 這一期各層占總額的 %（100% 堆疊）；總額沒有給就用各段加總
export function agingShares(period: AgingPeriod): Record<string, number> {
  const total = period.total ?? period.buckets.reduce((sum, bucket) => sum + (bucket.amount ?? 0), 0)
  const shares: Record<string, number> = {}
  if (!total) return shares
  for (const bucket of period.buckets) {
    const name = agingLayerName(bucket)
    shares[name] = (shares[name] ?? 0) + (bucket.amount ?? 0) / total * 100
  }
  return shares
}

// 圖只畫逾期的部分（2026-11-22，使用者選「只畫逾期部分」：九成以上是未逾期，100% 長條上逾期只剩一條細線）：各段占未逾期加逾期的 %，
// 加起來就是逾期占比（個別評估兩邊都不算，同數據中台的算法）。整段期間都沒有逾期占比（發票日、信用風險階段口徑）才畫 100% 的分布。
// 看的是有沒有逾期占比、不是有沒有逾期的列（2026-11-24）：只列逾期、沒有未逾期的那幾季（overdue_only）照列算會畫成逾期 100%
export const hasOverdueRatio = (periods: AgingPeriod[]) => periods.some(period => period.overdueRatio !== null)

// 逾期各段的金額（千元），同一層的幾列加總
export function agingOverdueAmounts(period: AgingPeriod): Record<string, number> {
  const amounts: Record<string, number> = {}
  for (const bucket of period.buckets.filter(item => item.kind === 'overdue')) {
    const name = agingLayerName(bucket)
    amounts[name] = (amounts[name] ?? 0) + (bucket.amount ?? 0)
  }
  return amounts
}

export function agingOverdueShares(period: AgingPeriod): Record<string, number> {
  const base = period.buckets.filter(bucket => bucket.kind === 'not_overdue' || bucket.kind === 'overdue').reduce((sum, bucket) => sum + (bucket.amount ?? 0), 0)
  if (!base) return {}
  return Object.fromEntries(Object.entries(agingOverdueAmounts(period)).map(([name, amount]) => [name, amount / base * 100]))
}

// 財報沒有帳齡表、只說明應收帳款都沒有逾期的季（數據中台 2026-12-20 起列進來，逾期占比 0、沒有分段；使用者「好，這樣也比較能夠溯源到原始資料」：
// 篩選已經寫 0%，帳齡頁原本看不到那幾季，1213 停在 2024 Q1）。逾期圖畫成 0%，提示框寫這一句；最新一季是這種時不放分段表。
// 各家原文寫法不同（「均為未逾期」「均無逾期之情事」…），所以這句是轉述、不加引號
export const ALL_NOT_OVERDUE_NOTE = '財報沒有帳齡表，只說明應收帳款都沒有逾期'
export const isAllNotOverdueStated = (period: AgingPeriod) => period.agingBasis === 'all_not_overdue_stated'
// 這一季有東西可畫：有分段，或只說明都沒有逾期（沒有分段、逾期占比 0）。頁面切頭尾的空季用它，只看分段的話 1213 最新 7 季會被切掉
export const agingHasData = (period: AgingPeriod) => period.buckets.length > 0 || isAllNotOverdueStated(period)

// 只揭露一部分天期的季：發票日口徑、數據中台說分段沒有涵蓋全部應收帳款（coversAllReceivables false）。total 只是揭露的那幾段的合計、
// 不是應收帳款總額（1213 大飲 2021Q1～2024Q1 只申報「90天以上」、2022Q2 起是 0，資產負債表的淨額是 120～748 千元，頁面原本寫「應收帳款總額 0元」；
// 1104 2014～2017 有幾季只申報 121 天以上）。只列逾期的季也是 false，那種另外寫「逾期合計」，不算在這裡
export function agingPartial(period: AgingPeriod): boolean {
  return period.agingBasis === 'invoice_age' && period.coversAllReceivables === false
}

// 三種圖：逾期占比（overdue）、100% 的分布（distribution）、逾期各段的金額（amounts，2026-12-13：只列逾期的季算不出占比，
// 仁寶 2324 的 47 季都是。12-14 數據中台驗過資產負債表的應收帳款不能當分母：附註的範圍每家不一樣，所以這種季一直畫金額）
export type AgingChartMode = 'overdue' | 'distribution' | 'amounts'

// 圖上留白的那一季（null，不畫成 0，提示框寫原因）：逾期圖是沒有逾期占比的季（換過揭露方式的公司，2201 有四種）；分布圖是沒有帳齡分段的季
//（2018 整年的申報格式沒有帳齡表，數據中台 not_in_filing_format；沒擋的話分布圖畫成 0、提示框寫「應收帳款總額 0元」）與只列逾期的季
//（overdue_only：1101 的 2017 只列已逾期未減損，畫成 100%、總額 2,768萬元，2019 年是 358 億元）；金額圖是只列逾期以外的季
export function agingGap(period: AgingPeriod, mode: AgingChartMode): boolean {
  if (mode === 'overdue') return period.overdueRatio === null
  if (mode === 'amounts') return period.agingBasis !== 'overdue_only'
  return !period.buckets.length || period.agingBasis === 'overdue_only' || agingPartial(period)
}

// 區間裡有逾期占比就畫逾期的部分；整段都沒有時看區間裡最新一季有分段的：只列逾期就畫逾期各段的金額，跟答句說的那一季同一種，其他畫 100% 的分布。
// 留白的季的分段不進圖例。金額圖的值是千元
export function agingChartLayers(periods: AgingPeriod[]) {
  const newest = [...periods].reverse().find(period => period.buckets.length)
  const mode: AgingChartMode = hasOverdueRatio(periods) ? 'overdue' : newest?.agingBasis === 'overdue_only' ? 'amounts' : 'distribution'
  const names = agingLayerNames(periods.filter(period => !agingGap(period, mode)), mode === 'distribution' ? undefined : ['overdue'])
  const parts = periods.map(period => (agingGap(period, mode) ? null : mode === 'overdue' ? agingOverdueShares(period) : mode === 'amounts' ? agingOverdueAmounts(period) : agingShares(period)))
  return { mode, layers: names.map(name => ({ name, values: parts.map(part => (part ? part[name] ?? 0 : null)) })) }
}

export const agingPeriodLabel = (period: AgingPeriod) => `${period.fiscalYear} Q${period.fiscalQuarter}`

// 答句（卡片前的文字只寫答案）：有逾期占比的寫還沒逾期與逾期各多少、備抵損失；發票日口徑寫帳齡最短那一段占多少；其他的寫總額。money 是千元的格式
export function agingAnswer(period: AgingPeriod, money: (thousand: number) => string): string {
  const label = agingPeriodLabel(period)
  if (isAllNotOverdueStated(period)) return `${label} ${ALL_NOT_OVERDUE_NOTE}。`
  if (period.overdueRatio !== null) {
    const allowance = period.allowance ? `；備抵損失 ${money(Math.abs(period.allowance))}` : ''
    return `${label} 應收帳款有 ${(100 - period.overdueRatio).toFixed(2)}% 還沒逾期，逾期占 ${period.overdueRatio.toFixed(2)}%${allowance}。`
  }
  // 只列逾期的季（overdue_only；2026-12-13 有 19 家的最新一季是這樣，2324 仁寶 47 季都是）：total 只是逾期各列的加總，不是應收帳款總額
  if (period.agingBasis === 'overdue_only') return `${label} 逾期的應收帳款合計 ${money(period.total ?? 0)}。`
  const youngest = period.agingBasis === 'invoice_age'
    ? [...period.buckets].filter(bucket => bucket.kind === 'invoice_age').sort((a, b) => (a.fromDays ?? 0) - (b.fromDays ?? 0))[0]
    : undefined
  const total = period.total ?? 0
  if (youngest && agingPartial(period)) return `${label} 財報只揭露帳齡 ${agingLayerName(youngest).replace(/^帳齡 ?/, '')}的應收帳款，合計 ${money(total)}。`
  if (youngest?.amount != null && total > 0) return `${label} 應收帳款有 ${(youngest.amount / total * 100).toFixed(2)}% 帳齡在 ${agingLayerName(youngest).replace(/^帳齡 ?/, '')}。`
  return `${label} 應收帳款總額 ${money(total)}。`
}
