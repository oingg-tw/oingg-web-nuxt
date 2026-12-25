// 金融保險業的專屬卡片（2026-11-29，使用者：「金融保險業與建築營造業這麼特別，是否可以設計專屬卡片呢」→「做，塞進metrics頁面」→
// 「跟數據中台核對沒問題就可以開工了」；設計圖 https://claude.ai/artifact/X139So953faKx6cQZr8MY7 的 Main）：/stock/{code}/metrics 最上面。
// 金控類型與淨收益組成是數據中台算好的（GET /companies/financial-profile，經業務中台 /stocks/{symbol}/financial-profile，詞彙表「金融卡片」
// 那一列）；逾放比、覆蓋率、資本適足率、ROE 是型錄指標的最新一期（bankNames 看得出旗下銀行）。只寫數字與位置，不寫好壞。
// scripts/check-financial-profile.mjs 直接 import 這個檔案，所以不寫 import（fixedRateText、nullReasonShortText 是自動匯入的）

export type ReportingFormat = 'financial_holding' | 'bank' | 'securities_firm' | 'insurance' | 'other'
export type HoldingType = 'bank' | 'insurance' | 'securities' | 'bills' | 'conglomerate'
type ShareKey = 'bank' | 'insurance' | 'securities' | 'bills' | 'other'

interface Part { amount: number | null, sharePct: number | null }

export interface FinancialProfile {
  symbol: string
  reportingFormat: ReportingFormat | null
  financialHoldingType: { value: HoldingType | null, nullReason: string | null, fiscalYear: number | null, fiscalQuarter: number | null, shares: Record<ShareKey, number> | null }
  netRevenueComposition: { nullReason: string | null, fromYear: number | null, fromQuarter: number | null, toYear: number | null, toQuarter: number | null, quarters: number, netRevenue: number | null, interest: Part, feesAndCommissions: Part, insurance: Part, investmentTradingAndOther: Part }
}

export interface FinancialLatest { value: number | null, nullReason: string | null, period: string | null, bankNames?: string[] }
export interface FinancialCard { profile: FinancialProfile, metrics: Record<string, FinancialLatest> }

export const HOLDING_TYPE_LABELS: Record<HoldingType, string> = { bank: '銀行型', insurance: '壽險型', securities: '證券型', bills: '票券型', conglomerate: '綜合型' }
const SHARE_LABELS: Record<ShareKey, string> = { bank: '銀行', insurance: '保險', securities: '證券', bills: '票券', other: '其他' }
const FORMAT_KINDS: Record<ReportingFormat, string> = { financial_holding: '金控', bank: '銀行', securities_firm: '證券商', insurance: '保險公司', other: '金融公司' }

// 問句裡怎麼叫這一類（「兆豐金（2886）這類金控，先看哪幾個數字？」）
// 票券公司用銀行的格式申報、但不是銀行；沒有併進金控的上市票券公司只有華票
const BILLS_FINANCE_SYMBOLS = new Set(['2820'])
export const financialKindText = (profile: Pick<FinancialProfile, 'symbol' | 'reportingFormat'>): string =>
  BILLS_FINANCE_SYMBOLS.has(profile.symbol) ? '票券公司' : FORMAT_KINDS[profile.reportingFormat ?? 'other'] ?? '金融公司'

// 標題列的標籤：金控寫類型；不是金控寫申報格式（銀行、保險…）
export function financialTag(profile: FinancialProfile): string {
  const type = profile.financialHoldingType.value
  return type ? HOLDING_TYPE_LABELS[type] : financialKindText(profile)
}

// 淨收益組成：利息、手續費及佣金、保險服務結果（銀行是 null，不列）、投資交易與其他（淨收益減前三項，可以是負的）
const COMPOSITION_PARTS = [
  ['interest', '利息'],
  ['feesAndCommissions', '手續費'],
  ['insurance', '保險'],
  ['investmentTradingAndOther', '投資、交易與其他']
] as const

export function compositionParts(profile: FinancialProfile): { key: string, label: string, share: number }[] {
  const composition = profile.netRevenueComposition
  if (composition.nullReason || !composition.netRevenue) return []
  return COMPOSITION_PARTS.flatMap(([key, label]) => (composition[key].sharePct === null ? [] : [{ key, label, share: composition[key].sharePct! }]))
}

// 有負的一項（國泰金 2026 上半年投資、交易與其他 −29.49%）時畫不成比例條，只列數字
export const compositionDrawable = (parts: { share: number }[]): boolean => parts.length > 0 && parts.every(part => part.share >= 0)

// 組成的期間：金控不早於 2026 Q1（IFRS 17 才有保險服務結果），純銀行是近四季
export function compositionWindow(profile: FinancialProfile): string | null {
  const { fromYear, fromQuarter, toYear, toQuarter } = profile.netRevenueComposition
  if (!fromYear || !fromQuarter || !toYear || !toQuarter) return null
  if (fromYear === toYear) return fromQuarter === toQuarter ? `${toYear} Q${toQuarter}` : `${toYear} Q${fromQuarter}～Q${toQuarter}`
  return `${fromYear} Q${fromQuarter}～${toYear} Q${toQuarter}`
}

// 逾放比與覆蓋率是銀行的數字：金控寫旗下銀行（兩家以上寫合計），銀行自己的不加字（數據中台 11-29 約的寫法）
function bankScope(profile: FinancialProfile, latest: FinancialLatest | undefined): string {
  if (profile.reportingFormat !== 'financial_holding') return ''
  const count = latest?.bankNames?.length ?? 0
  return count > 1 ? '（旗下銀行合計）' : '（旗下銀行）'
}

export interface FinancialRow { label: string, value: string, period: string | null }

// 卡片的列：逾放比、覆蓋率（銀行資本適足率只給銀行，金控看集團的那一條）、ROE。整支不適用的（沒有銀行的金控、保險公司）不列
const OPTIONAL_CODES = new Set(['bankCreditCostRatio', 'bankLoanToDepositRatio', 'bankCostToIncomeRatio'])
export function financialRows(profile: FinancialProfile, metrics: Record<string, FinancialLatest>): FinancialRow[] {
  const codes: [string, string][] = [
    ...(profile.reportingFormat === 'bank' ? [['bankCarRatio', '資本適足率'] as [string, string]] : []),
    // 短名稱（設計圖第 5 版的寫法）：完整名稱在各自的指標頁；長的名稱加上「（旗下銀行合計）」在手機上折成兩行
    ['bankNplRatio', '逾放比'],
    ['bankNplCoverageRatio', '覆蓋率'],
    // 2026-12-25 使用者選「加」：呆帳花多少、存款借出去多少、賺 100 元花多少費用
    ['bankCreditCostRatio', '呆帳費用率（近四季）'],
    ['bankLoanToDepositRatio', '存放比'],
    ['bankCostToIncomeRatio', '成本收入比（近四季）'],
    ['roe', 'ROE（近四季）']
  ]
  return codes.flatMap(([code, label]) => {
    const latest = metrics[code]
    // 後來加的三列沒有數字就不列（多數金控 2026 年換會計準則，近四季算不出來；票券公司沒有存款），不多一列「無法計算」
    if (OPTIONAL_CODES.has(code) && latest?.value == null) return []
    if (!latest || (latest.value === null && (!latest.nullReason || latest.nullReason === 'not_applicable_industry'))) return []
    // 沒有銀行子公司的金控（國票金）：逾放比、覆蓋率沒有 bankNames 也沒有數字，不列，不寫「（旗下銀行）無法計算」
    if (code.startsWith('bankNpl') && profile.reportingFormat === 'financial_holding' && latest.value === null && !latest.bankNames?.length) return []
    const scoped = code.startsWith('bankNpl') ? `${label}${bankScope(profile, latest)}` : label
    return [{ label: scoped, value: latest.value === null ? nullReasonShortText(latest.nullReason) : fixedRateText(latest.value), period: latest.period }]
  })
}

// 金控集團資本適足率：法定下限 100%，畫成參考線；只有金控、只有半年報與年報有
export function groupCapital(profile: FinancialProfile, metrics: Record<string, FinancialLatest>): { value: number, period: string | null } | null {
  const latest = metrics.groupCapitalAdequacyRatio
  if (profile.reportingFormat !== 'financial_holding' || latest?.value == null) return null
  return { value: latest.value, period: latest.period }
}

// 有東西可以放才有卡片：金控類型或淨收益組成至少一樣（證券商、用一般業格式申報的四家 reportingFormat other 兩段都不適用，沒有卡片）
export const hasFinancialCard = (profile: FinancialProfile | null | undefined): boolean => Boolean(profile && (profile.financialHoldingType.value || compositionParts(profile).length))

// 卡片前的一句（至多 80 字）：金控寫類型與那一類的占比；不是金控寫淨收益最大的一項
export function financialAnswer(profile: FinancialProfile): string | null {
  const type = profile.financialHoldingType
  if (type.value && type.shares) {
    const ranked = (Object.entries(type.shares) as [ShareKey, number][]).filter(([key]) => key !== 'other').sort((a, b) => b[1] - a[1])
    if (type.value === 'conglomerate') {
      const [first, second] = ranked
      return first && second ? `綜合型金控：子公司的獲利 ${SHARE_LABELS[first[0]]} ${fixedRateText(first[1])}、${SHARE_LABELS[second[0]]} ${fixedRateText(second[1])}，沒有一類過半。` : null
    }
    const key: ShareKey = type.value
    return `${HOLDING_TYPE_LABELS[type.value]}金控：子公司的獲利有 ${fixedRateText(type.shares[key])} 來自${SHARE_LABELS[key]}。`
  }
  const parts = compositionParts(profile)
  const window = compositionWindow(profile)
  if (!parts.length) return null
  const largest = parts.reduce((best, part) => (part.share > best.share ? part : best))
  return `淨收益${window ? `（${window}）` : ''}有 ${fixedRateText(largest.share)} 來自${largest.label}。`
}
