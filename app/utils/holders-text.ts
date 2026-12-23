import type { ShareholdingDistribution } from '#shared/types/screener-detail'

type HolderWeek = ShareholdingDistribution['weeks'][number]

// 持有人結構的答句與 meta description（ETF 面向、個股 /holders 共用，2026-11-12）。只陳述「持有多少的人占多少」，不寫散戶、大戶、
// 籌碼集中這種帶判斷的詞。答句寫比例最高的兩組，每一組都在下面的表裡（2026-11-06，使用者：「卡片之前的文字描述過多了，會失焦」）
export function holdersAnswer(week: HolderWeek | undefined): string | null {
  const [first, second] = [...(week?.groups ?? [])].sort((a, b) => b.custodyPct - a.custodyPct)
  if (!week || !first) return null
  return `${week.dataDate} 集保資料，比例最高的是 ${first.name} ${first.custodyPct.toFixed(2)}%${second ? `，其次是 ${second.name} ${second.custodyPct.toFixed(2)}%` : ''}。`
}

// 全部列出的長句給搜尋結果。name 是「短名（代號）」
export function holdersDescription(weeks: HolderWeek[], name: string): string | null {
  const week = weeks.at(-1)
  if (!week) return null
  const groups = week.groups.map(group => `${group.name} ${group.custodyPct.toFixed(2)}%`).join('、')
  return `${week.dataDate} 集保資料，${name}依持有張數分組的集保比例：${groups}。資料從 ${weeks[0]!.dataDate} 起，共 ${weeks.length} 週。`
}

// 股權分散表（數據中台 B 批第 8 項，2026-11-22；設計 https://claude.ai/artifact/BffXAybhLkibJSNAcRTDkz）：MOPS 一年一期、股東名簿基準日，
// 只有最新一期（詞彙表二之五之七）。跟上面的每週集保是不同的表：那張依持有張數分組，這張依股東類別，答句各寫各的日期，兩段不互相比
export interface ShareholderDistribution {
  symbol: string
  dataDate: string | null
  shareholderMeetingDate: string | null
  totalShareholders: number | null
  totalShares: number | null
  categories: { category: string; holderCount: number | null; shares: number | null; sharesPct: number | null }[]
  // 董監與大股東合計：跟 11 類重疊，不是第 12 類
  directorsAndMajorShareholders: { holderCount: number | null; shares: number | null; sharesPct: number | null } | null
}

// 11 類的名稱照詞彙表，表格照 MOPS 的順序全部列出
export const HOLDER_CATEGORY_LABELS: Record<string, string> = {
  government_agency: '政府機構',
  domestic_financial_institution: '本國金融機構',
  domestic_securities_trust_fund: '本國證券投資信託基金',
  domestic_corporate: '本國公司法人',
  domestic_other_juristic: '本國其他法人',
  foreign_financial_institution: '外國金融機構',
  foreign_juristic: '外國法人',
  foreign_securities_trust_fund: '外國證券投資信託基金',
  domestic_individual: '本國自然人',
  foreign_individual: '外國自然人',
  treasury_stock: '庫藏股'
}

// 圖上合成 7 組（11 段的比例條讀不出東西），順序固定、每組顏色跟著組走；不到 2% 的再併進「其他」（全站組成圖的規則，foldSmallLayers），
// 一段都是 0 的不畫。foldSmallLayers 用 Nuxt 的自動匯入：寫成相對路徑的 import，伺服器打包把它當外部模組、路徑又多算一層（2026-11-22 建置失敗）
const HOLDER_GROUPS: [string, string[]][] = [
  ['外國法人與基金', ['foreign_financial_institution', 'foreign_juristic', 'foreign_securities_trust_fund']],
  ['本國自然人', ['domestic_individual']],
  ['政府機構', ['government_agency']],
  ['本國金融機構與投信基金', ['domestic_financial_institution', 'domestic_securities_trust_fund']],
  ['本國公司與其他法人', ['domestic_corporate', 'domestic_other_juristic']],
  ['外國自然人', ['foreign_individual']],
  ['庫藏股', ['treasury_stock']]
]
export const HOLDER_OTHERS = '其他'
export const HOLDER_GROUP_NAMES = [...HOLDER_GROUPS.map(([name]) => name), HOLDER_OTHERS]

// base：併進其他之後名字變成「其他（含…）」，顏色照原本那一組
export interface HolderTypeGroup {
  name: string
  base: string
  pct: number
}

export function holderTypeGroups(distribution: ShareholderDistribution | null | undefined): HolderTypeGroup[] {
  if (!distribution?.categories.length) return []
  const pctOf = (codes: string[]) => codes.reduce((sum, code) => sum + (distribution.categories.find(item => item.category === code)?.sharesPct ?? 0), 0)
  const layers = [...HOLDER_GROUPS.map(([name, codes]) => ({ name, values: [pctOf(codes)] })), { name: HOLDER_OTHERS, values: [0] }]
  return foldSmallLayers(layers, Object.fromEntries(HOLDER_GROUPS.map(([name]) => [name, HOLDER_OTHERS])))
    .map(layer => ({ name: layer.name, base: layer.name.split('（')[0]!, pct: layer.values[0]! }))
}

// 答句寫比例最高的兩組（卡片前的文字只寫答案，其餘在圖例與表格）
export function holderTypeAnswer(distribution: ShareholderDistribution | null | undefined): string | null {
  const [first, second] = holderTypeGroups(distribution).sort((a, b) => b.pct - a.pct)
  if (!distribution?.dataDate || !first) return null
  return `${distribution.dataDate} 的股東名簿上，${first.name}持有 ${first.pct.toFixed(2)}%${second ? `，${second.name} ${second.pct.toFixed(2)}%` : ''}。`
}

// 董監質押比例（歷年圖 2026-12-16，使用者：「其他按照建議」）：公開觀測站每月一筆，2009 年起、含興櫃
export interface PledgeRatioHistory {
  entries: { yearMonth: string; pledgePct: number | null }[]
}
export interface PledgeMonth {
  label: string
  values: { pledge: { value: number | null } }
}

// 由舊到新，每個月一格。離開市場又回來的公司（4989 在 2017-06 以前缺一段）沒有資料的月份補成空的，線不跨過去（全站的規則：範圍內沒有值的
// 期別留空白）。periodIndex 用自動匯入，同上面的 foldSmallLayers
export function pledgeMonths(history: PledgeRatioHistory | null | undefined): PledgeMonth[] {
  const byMonth = new Map(history?.entries.map(entry => [entry.yearMonth, entry.pledgePct]))
  const listed = [...byMonth.keys()].sort()
  if (!listed.length) return []
  const first = periodIndex(listed[0]!, 12)!
  return Array.from({ length: periodIndex(listed.at(-1)!, 12)! - first + 1 }, (_, offset) => {
    const label = `${Math.floor((first + offset) / 12)}-${String((first + offset) % 12 + 1).padStart(2, '0')}`
    return { label, values: { pledge: { value: byMonth.get(label) ?? null } } }
  })
}

// 最近一個月，加上有資料以來最高的那個月（圖沒有表格，這兩個數字要寫得出來）
export function pledgeAnswer(months: PledgeMonth[]): string | null {
  const points = months.flatMap(({ label, values }) => (values.pledge.value === null ? [] : [{ label, pct: values.pledge.value }]))
  const latest = points.at(-1)
  if (!latest) return null
  const text = (pct: number) => `${pct.toFixed(2)}%`
  const month = (label: string) => `${label.slice(0, 4)} 年 ${Number(label.slice(5))} 月`
  const since = `${points[0]!.label.slice(0, 4)} 年以來`
  const highest = points.reduce((best, point) => (point.pct > best.pct ? point : best))
  const past = highest.pct === latest.pct ? `最高也是 ${text(latest.pct)}` : `最高 ${text(highest.pct)}（${month(highest.label)}）`
  return `董監質押比例 ${text(latest.pct)}（${month(latest.label)}）${points.length > 1 ? `，${since}${past}` : ''}。`
}

// 外資及陸資持有多少、比三個月前增減多少（2026-12-23）
export function foreignHoldingAnswer(holding: { date: string; pct: number; change: number | null } | null | undefined): string | null {
  if (!holding) return null
  const { date, pct, change } = holding
  const points = Math.abs(change ?? 0).toFixed(2)
  const compared = change === null ? '' : points === '0.00' ? '，跟三個月前一樣' : `，比三個月前${change > 0 ? '增加' : '減少'} ${points} 個百分點`
  return `外資及陸資持有 ${pct.toFixed(2)}%${compared}（資料日期 ${date}）。`
}
