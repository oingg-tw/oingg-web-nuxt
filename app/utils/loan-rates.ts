// 評估房貸利率（安盈選貸 /loan/rate-check，2026-12-30，使用者：「要輸入各種屋況人況區域，用來評估貸款利率」）：業務中台 GET /loans/home-purchase-loan-rates
//（聯徵中心官網，七種條件），下架時是 404，退回 GET /loans/new-mortgage-rates（開放資料，縣市與年齡）。兩支同一個形狀、範圍不同，一次只用一支。
// 都是最近三個月新借房貸的平均利率，一次只分一種條件，沒有交叉的。所以只把每一種條件各自的平均並排、寫出最低到最高，
// 不加起來算成一個數字。有哪些條件看端點給什麼。scripts/check-loan-rates.mjs 檢查
interface RateAverage {
  // 筆數，聯徵中心官網那一支才有
  sampleCount?: number | null
  // 來源沒公布的組（筆數太少）是 null
  averageRatePct: number | null
}
export interface RateGroup extends RateAverage {
  code: string
  name: string
  // 鄉鎮所屬的縣市，其他條件沒有
  countyCode?: string | null
}
// 每一種條件自己的平均：縣市那份少了沒有縣市資料的案件（約一成，利率偏高），跟 overall 比會讓多數縣市看起來都便宜，所以各組跟同一種條件的平均比
export interface RateFactorGroups extends RateAverage { factor: string; groups: RateGroup[] }
export interface MortgageRates {
  startYearMonth: string
  endYearMonth: string
  // 來源的發布日期，聯徵中心官網那一支才有這一欄
  announcementDate?: string | null
  overall: RateAverage
  factors: RateFactorGroups[]
}

// 頁面上的順序與名稱；端點給了、這裡沒列的條件不畫
export const RATE_FACTORS = [
  { factor: 'county', name: '縣市' },
  { factor: 'township', name: '鄉鎮市區' },
  { factor: 'building_type', name: '房屋類型' },
  { factor: 'building_age', name: '屋齡' },
  { factor: 'age', name: '年齡' },
  { factor: 'annual_income', name: '年收入' },
  { factor: 'education', name: '學歷' }
] as const
export type RateFactor = (typeof RATE_FACTORS)[number]['factor']
// 每一種條件選了哪一組的代碼；沒選是空的
export type RateAnswers = Partial<Record<RateFactor, string>>

// 縣市由北到南、再到東部與離島。端點照代碼排，新北在第六個，不好找
const COUNTY_ORDER = 'AFCHOJKBNMPIQDETGUVXWZ'

// 鄉鎮只列選到的那個縣市的
export function rateGroups(data: MortgageRates, factor: RateFactor, answers: RateAnswers): RateGroup[] {
  const groups = data.factors.find(item => item.factor === factor)?.groups ?? []
  if (factor === 'county') return [...groups].sort((a, b) => COUNTY_ORDER.indexOf(a.code) - COUNTY_ORDER.indexOf(b.code))
  return groups.filter(group => factor !== 'township' || group.countyCode === answers.county)
}

const pickedGroup = (data: MortgageRates, factor: RateFactor, answers: RateAnswers) => rateGroups(data, factor, answers).find(group => group.code === answers[factor])
// 不到這個筆數就寫出來：一兩筆就會把平均拉高或拉低
const FEW_SAMPLES = 30

// 2026-07、2026-09 → 2026 年 7～9 月
export function ratePeriod({ startYearMonth, endYearMonth }: MortgageRates): string {
  const [startYear, startMonth] = startYearMonth.split('-').map(Number)
  const [endYear, endMonth] = endYearMonth.split('-').map(Number)
  if (startYearMonth === endYearMonth) return `${endYear} 年 ${endMonth} 月`
  return startYear === endYear ? `${endYear} 年 ${startMonth}～${endMonth} 月` : `${startYear} 年 ${startMonth} 月～${endYear} 年 ${endMonth} 月`
}

export interface RateRow { factor: RateFactor; name: string; note: string; few: string; rate: string; gap: string }

// 一種條件一列：選了寫自己那一組、跟這種條件的平均差多少，還沒選寫各組最低到最高
export function rateRows(data: MortgageRates, answers: RateAnswers): RateRow[] {
  return RATE_FACTORS.flatMap(({ factor, name }): RateRow[] => {
    const groups = rateGroups(data, factor, answers)
    if (!groups.length) return []
    const picked = pickedGroup(data, factor, answers)
    const rate = picked?.averageRatePct ?? null
    if (!picked || rate === null) {
      const rates = groups.map(group => group.averageRatePct).filter(rate => rate !== null)
      return [{ factor, name, note: '還沒選', few: '', rate: rates.length ? [...new Set([Math.min(...rates), Math.max(...rates)])].map(value => value.toFixed(2)).join('～') : '－', gap: '－' }]
    }
    const average = data.factors.find(item => item.factor === factor)!.averageRatePct
    const gap = average === null ? null : Math.round((rate - average) * 100) / 100
    return [{
      factor,
      name: picked.name,
      note: average === null ? name : `${name}平均 ${average.toFixed(2)}`,
      few: (picked.sampleCount ?? FEW_SAMPLES) < FEW_SAMPLES ? `只有 ${picked.sampleCount} 筆，樣本少` : '',
      rate: rate.toFixed(2),
      gap: gap === null ? '－' : gap ? `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(2)}` : '一樣'
    }]
  })
}

// 選了的條件裡，平均利率最低與最高的；都沒選、或那幾組都沒有數字是 null
export function rateRange(data: MortgageRates, answers: RateAnswers): { low: number; high: number; count: number } | null {
  const rates = RATE_FACTORS.map(({ factor }) => pickedGroup(data, factor, answers)?.averageRatePct ?? null).filter(rate => rate !== null)
  return rates.length ? { low: Math.min(...rates), high: Math.max(...rates), count: rates.length } : null
}

export function rateCheckAnswer(data: MortgageRates, answers: RateAnswers): string {
  const { averageRatePct } = data.overall
  if (averageRatePct === null) return ''
  const overall = `${ratePeriod(data)}新借的房貸，全部平均 ${averageRatePct.toFixed(2)}%`
  const range = rateRange(data, answers)
  if (!range) return `${overall}。選幾個條件，看跟你同一組的人借到多少。`
  const { low, high, count } = range
  return `你選的 ${count} 個條件，平均利率${low === high ? `是 ${low.toFixed(2)}%` : `在 ${low.toFixed(2)}%～${high.toFixed(2)}% 之間`}；${overall}。`
}
