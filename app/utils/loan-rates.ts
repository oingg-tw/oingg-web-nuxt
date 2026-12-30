import type { LoanInput } from './my-loans'

// 評估房貸利率（安盈選貸 /loan/rate-check，2026-12-30，使用者：「要輸入各種屋況人況區域，用來評估貸款利率」）：聯合徵信中心新借房貸的平均利率，
// 一次只分一種條件（屋齡的平均、縣市的平均…），來源沒有交叉的。所以只把每一種條件各自的平均並排、寫出最低到最高，不把它們加起來算成一個數字。
// 有哪些條件看端點給什麼。scripts/check-loan-rates.mjs 檢查
export interface RateGroup {
  code: string
  name?: string | null
  // 用數字分的條件（屋齡、年齡、年收入）：含下限、不含上限；null 是沒有上限或下限
  from?: number | null
  to?: number | null
  countyCode?: string | null
  sampleCount: number | null
  averageRatePct: number | null
  averageLoanToValuePct: number | null
}
export interface MortgageRates {
  period: string
  overall: { sampleCount: number | null; averageRatePct: number | null; averageLoanToValuePct: number | null }
  factors: { factor: string; groups: RateGroup[] }[]
}

// 頁面上的順序與寫法；端點給了、這裡沒列的條件不畫。number 是填數字、對到哪一段，其他是選單
export const RATE_FACTORS = [
  { factor: 'county', name: '縣市' },
  { factor: 'township', name: '鄉鎮市區' },
  { factor: 'building_type', name: '房屋類型' },
  { factor: 'building_age', name: '屋齡', number: true, unit: '年', example: 15 },
  { factor: 'age', name: '年齡', number: true, unit: '歲', example: 38 },
  { factor: 'annual_income', name: '年收入', number: true, unit: '萬元', example: 120 },
  { factor: 'education', name: '學歷' }
] as const
export type RateFactor = (typeof RATE_FACTORS)[number]
export type RateAnswers = Partial<Record<RateFactor['factor'], LoanInput | string>>

export const groupsOf = (data: MortgageRates, factor: string): RateGroup[] => data.factors.find(item => item.factor === factor)?.groups ?? []

export function groupName(group: RateGroup, factor: RateFactor): string {
  if (!('number' in factor)) return group.name ?? group.code
  const { from, to } = group
  if (to == null) return `${from} ${factor.unit}以上`
  return from == null || from === 0 ? `不到 ${to} ${factor.unit}` : `${from}～${to} ${factor.unit}`
}

// 讀者填的落在哪一組；沒填、或來源沒有那一段是 undefined
export function pickedGroup(data: MortgageRates, { factor, ...rest }: RateFactor, answer: LoanInput | string | undefined): RateGroup | undefined {
  if (answer === undefined || answer === '') return undefined
  return groupsOf(data, factor).find(group => ('number' in rest
    ? typeof answer === 'number' && answer >= (group.from ?? 0) && (group.to == null || answer < group.to)
    : group.code === answer))
}

export interface RateRow { name: string; group: string | null; rate: string; gap: string; loanToValue: string }

const spread = (values: (number | null)[], digits: number): string => {
  const known = values.filter(value => value !== null)
  if (!known.length) return '－'
  const [low, high] = [Math.min(...known).toFixed(digits), Math.max(...known).toFixed(digits)]
  return low === high ? low : `${low}～${high}`
}

// 一種條件一列：填了寫自己那一組，還沒填寫各組最低到最高。鄉鎮有 368 個，選了縣市才列那個縣市的
export function rateRows(data: MortgageRates, answers: RateAnswers): RateRow[] {
  const base = data.overall.averageRatePct
  return RATE_FACTORS.flatMap((factor): RateRow[] => {
    const groups = groupsOf(data, factor.factor).filter(group => factor.factor !== 'township' || group.countyCode === answers.county)
    if (!groups.length) return []
    const picked = pickedGroup(data, factor, answers[factor.factor])
    if (!picked) return [{ name: factor.name, group: null, rate: spread(groups.map(group => group.averageRatePct), 2), gap: '－', loanToValue: spread(groups.map(group => group.averageLoanToValuePct), 0) }]
    const rate = picked.averageRatePct
    const gap = rate === null || base === null ? null : Math.round((rate - base) * 100) / 100
    return [{
      name: factor.name,
      group: groupName(picked, factor),
      rate: rate === null ? '－' : rate.toFixed(2),
      gap: gap === null ? '－' : gap ? `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(2)}` : '一樣',
      loanToValue: picked.averageLoanToValuePct?.toFixed(0) ?? '－'
    }]
  })
}

// 填了的條件裡，平均利率最低與最高的；都沒填、或那幾組都沒有數字是 null
export function rateRange(data: MortgageRates, answers: RateAnswers): { low: number; high: number; count: number } | null {
  const rates = RATE_FACTORS.map(factor => pickedGroup(data, factor, answers[factor.factor])?.averageRatePct ?? null).filter(rate => rate !== null)
  return rates.length ? { low: Math.min(...rates), high: Math.max(...rates), count: rates.length } : null
}

export function rateCheckAnswer(data: MortgageRates, answers: RateAnswers): string {
  const { averageRatePct } = data.overall
  if (averageRatePct === null) return ''
  const overall = `${data.period} 新借的房貸，全部平均 ${averageRatePct.toFixed(2)}%`
  const range = rateRange(data, answers)
  if (!range) return `${overall}。填幾個條件，看跟你同一組的人借到多少。`
  const { low, high, count } = range
  return `你填的 ${count} 個條件，平均利率${low === high ? `是 ${low.toFixed(2)}%` : `在 ${low.toFixed(2)}%～${high.toFixed(2)}% 之間`}；${overall}。`
}
