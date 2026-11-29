// 建材營造業的專屬卡片（2026-11-29，使用者：「金融保險業與建築營造業這麼特別，是否可以設計專屬卡片呢」→「做，塞進metrics頁面」→
// 「跟數據中台核對沒問題就可以開工了」；設計圖 https://claude.ai/artifact/X139So953faKx6cQZr8MY7）：/stock/{code}/metrics 最上面。
// 分類、存貨細項、利息資本化、合約負債對合約資產比都是數據中台算好的（GET /companies/construction-profile，經業務中台
// /stocks/{symbol}/construction-profile，詞彙表「建材營造卡片」那一列）；其餘幾支是型錄裡已有的指標最新一期。這裡只決定放哪幾組、怎麼寫：
// 只寫數字與位置，不寫好壞。
// scripts/check-construction-profile.mjs 直接 import 這個檔案，所以不寫 import（fixedRateText、formatMoney、nullReasonShortText 是自動匯入的）

export type SubIndustry = 'developer' | 'contractor' | 'building_materials'

interface Part { amount: number | null, sharePct: number | null }

export interface ConstructionProfile {
  symbol: string
  subIndustry: { value: SubIndustry | null, nullReason: string | null, fiscalYear: number | null, fiscalQuarter: number | null, constructionInventoriesToAssets: number | null, contractAssetsToAssets: number | null, developerAndContractor: boolean }
  inventoryBreakdown: { nullReason: string | null, fiscalYear: number | null, fiscalQuarter: number | null, inventories: number | null, landHeldForConstructionSite: Part, constructionInProgress: Part, buildingsAndLandHeldForSale: Part, prepaymentForLandPurchases: Part }
  borrowingCostsCapitalised: { nullReason: string | null, fiscalYear: number | null, fiscalQuarter: number | null, currentQuarter: number | null, yearToDate: number | null, scope: string | null }
  contractLiabilitiesToContractAssets: { value: number | null, nullReason: string | null, fiscalYear: number | null, fiscalQuarter: number | null }
  // 營業利益率偏離趨勢（百分點，數據中台 8b6f4ab）：篩選欄位那支對建材營造業不適用，卡片自己算；建商（沒有兼營造）是 not_applicable_industry。
  // 舊的回應沒有這個鍵：那一列不畫
  operatingMarginTrendDeviation?: { value: number | null, nullReason: string | null, fromYear: number | null, toYear: number | null, years: number | null }
}

// 型錄裡已有的指標，各取最新一期（伺服器照 shared/utils/construction-card.ts 的表讀好一起給）：代碼 → 值、沒有值的原因、哪一期
export interface LatestValue { value: number | null, nullReason: string | null, period: string | null }
export type ConstructionMetrics = Record<string, LatestValue>
export interface ConstructionCard { profile: ConstructionProfile, metrics: ConstructionMetrics }

export const SUB_INDUSTRY_LABELS: Record<SubIndustry, string> = { developer: '建商', contractor: '營造', building_materials: '建材' }

// 放哪幾組：分類的那一組；建商與營造的痕跡都 ≥ 總資產 10%（數據中台的 developerAndContractor）兩組都放，大的那組在前；判斷不了就沒有卡片
export type ConstructionGroup = 'developer' | 'contractor' | 'materials'
export function constructionGroups(profile: ConstructionProfile | null | undefined): ConstructionGroup[] {
  const value = profile?.subIndustry.value
  if (!value) return []
  if (value === 'building_materials') return ['materials']
  const other: ConstructionGroup = value === 'developer' ? 'contractor' : 'developer'
  return profile.subIndustry.developerAndContractor ? [value, other] : [value]
}

// 問句裡怎麼叫這一類（「華固（2548）這類建商，先看哪幾個數字？」）
export function constructionKindText(profile: ConstructionProfile | null | undefined): string {
  const groups = constructionGroups(profile)
  if (groups.length === 2) return '建商兼營造'
  return groups[0] === 'developer' ? '建商' : groups[0] === 'contractor' ? '營造廠' : '建材公司'
}

const INVENTORY_PARTS = [
  ['landHeldForConstructionSite', '營建用地'],
  ['constructionInProgress', '在建房地'],
  ['buildingsAndLandHeldForSale', '待售房地'],
  ['prepaymentForLandPurchases', '預付土地款']
] as const

// 存貨組成的長條：營建存貨四項各占存貨的比例（上游的 sharePct），0 的不畫；沒有細項就沒有長條
export function inventoryParts(profile: ConstructionProfile): { key: string, label: string, share: number }[] {
  const breakdown = profile.inventoryBreakdown
  if (breakdown.nullReason || !breakdown.inventories) return []
  return INVENTORY_PARTS.map(([key, label]) => ({ key, label, share: breakdown[key].sharePct ?? 0 })).filter(part => part.share > 0)
}

const quarterText = (fiscalYear: number | null, fiscalQuarter: number | null): string | null => (fiscalYear && fiscalQuarter ? `${fiscalYear} Q${fiscalQuarter}` : null)

// 一列：名稱、數字（沒有值的寫原因）、哪一期
export interface CardRow { label: string, value: string, period: string | null }

const daysText = (value: number): string => `${value.toFixed(2)} 天`

const metricRow = (metrics: ConstructionMetrics, code: string, label: string, format: (value: number) => string = fixedRateText): CardRow => {
  const latest = metrics[code]
  return { label, value: latest?.value == null ? nullReasonShortText(latest?.nullReason ?? null) : format(latest.value), period: latest?.period ?? null }
}

// 計入存貨的利息：上游是千元。第四季只有年報的全年數（currentQuarter 是 null），寫全年；有營建存貨細項、附註卻沒列是 missing_input
//（多半是沒有資本化，但附註沒寫也一樣，分不出來；數據中台 11-29），寫「附註未揭露」
function borrowingRow(profile: ConstructionProfile): CardRow {
  const cost = profile.borrowingCostsCapitalised
  const period = quarterText(cost.fiscalYear, cost.fiscalQuarter)
  if (cost.currentQuarter === null && cost.fiscalQuarter === 4 && cost.yearToDate !== null) return { label: '全年計入存貨的利息', value: formatMoney(cost.yearToDate * 1000), period }
  const value = cost.currentQuarter !== null ? formatMoney(cost.currentQuarter * 1000) : cost.nullReason === 'missing_input' ? '附註未揭露' : nullReasonShortText(cost.nullReason)
  return { label: '本季計入存貨的利息', value, period }
}

// 營業利益率偏離趨勢：近 10 年年報營業利益率對年份迴歸的殘差標準誤（百分點）。建商是不適用（交屋才認列，利潤率跟著交屋起伏），不列
function trendRow(profile: ConstructionProfile): CardRow[] {
  const trend = profile.operatingMarginTrendDeviation
  if (!trend || trend.nullReason === 'not_applicable_industry') return []
  const period = trend.fromYear && trend.toYear ? `${trend.fromYear}～${trend.toYear}` : null
  return [{ label: '營業利益率偏離趨勢', value: trend.value === null ? nullReasonShortText(trend.nullReason) : `${trend.value.toFixed(2)} 個百分點`, period }]
}

// 每一組自己的列。一個數字只寫一次：待售房地的占比在存貨組成的圖例裡；兩組都放時合約負債占股本是建商那一組的大數字，營造那組不再列；
// 有息負債權益比與負債比率在最後（sharedRows）
export function groupRows(group: ConstructionGroup, profile: ConstructionProfile, metrics: ConstructionMetrics): CardRow[] {
  if (group === 'developer') return [borrowingRow(profile)]
  if (group === 'contractor') {
    const liabilities = constructionGroups(profile).includes('developer') ? [] : [metricRow(metrics, 'contractLiabilitiesToShareCapital', '合約負債占股本')]
    return [...liabilities, ...trendRow(profile)]
  }
  return [
    metricRow(metrics, 'grossMargin', '毛利率（近四季）'),
    metricRow(metrics, 'operatingMargin', '營業利益率（近四季）'),
    metricRow(metrics, 'inventoryDays', '存貨週轉天數（近四季）', daysText),
    ...trendRow(profile)
  ]
}

export const sharedRows = (metrics: ConstructionMetrics): CardRow[] => [
  metricRow(metrics, 'deRatio', '有息負債權益比'),
  metricRow(metrics, 'debtRatio', '負債比率')
]

// 合約負債對合約資產比：營造看誰先付錢。合約資產太小（建商、建材，low_base）時不寫比值
export function contractRatioText(profile: ConstructionProfile): string | null {
  const ratio = profile.contractLiabilitiesToContractAssets
  if (ratio.value === null) return null
  return `合約負債是合約資產的 ${ratio.value.toFixed(2)} 倍`
}

// 卡片前的一句（至多 80 字，全站規則）：這一類先看的那一兩個數字
export function constructionAnswer(profile: ConstructionProfile, metrics: ConstructionMetrics): string | null {
  const groups = constructionGroups(profile)
  if (!groups.length) return null
  const rate = (code: string) => (metrics[code]?.value == null ? null : fixedRateText(metrics[code]!.value!))
  if (groups.length === 2) {
    const { constructionInventoriesToAssets: inventory, contractAssetsToAssets: contract } = profile.subIndustry
    return inventory === null || contract === null ? null : `建商與營造兩邊都有：營建存貨占總資產 ${fixedRateText(inventory)}，合約資產占 ${fixedRateText(contract)}。`
  }
  if (groups[0] === 'developer') {
    const liabilities = rate('contractLiabilitiesToShareCapital')
    const held = profile.inventoryBreakdown.nullReason ? null : profile.inventoryBreakdown.buildingsAndLandHeldForSale.sharePct
    if (liabilities === null) return held === null ? null : `存貨裡待售房地占 ${fixedRateText(held)}。`
    return `合約負債（預收的房地款）是股本的 ${liabilities}${held === null ? '' : `，存貨裡待售房地占 ${fixedRateText(held)}`}。`
  }
  if (groups[0] === 'contractor') {
    const assets = rate('contractAssetsToAssets')
    const ratio = profile.contractLiabilitiesToContractAssets.value
    if (assets === null) return null
    return `合約資產占總資產 ${assets}${ratio === null ? '' : `，合約負債是它的 ${ratio.toFixed(2)} 倍`}。`
  }
  const deRatio = rate('deRatio')
  const margin = rate('operatingMargin')
  if (deRatio === null && margin === null) return null
  return [deRatio === null ? null : `有息負債權益比 ${deRatio}`, margin === null ? null : `營業利益率（近四季）${margin}`].filter(Boolean).join('，') + '。'
}
