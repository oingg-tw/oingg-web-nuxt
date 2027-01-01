import type { OccupationEntry, OccupationIndustry, OccupationPageData } from '#shared/types/occupation'

// 職業頁的資料（2027-01-01，使用者：「職業設計圖放去總經，可以開工」；設計 https://claude.ai/artifact/N3Zvnz5aXRTuqHa8Bf8XGk）。
// 上游一次給全部職業與各行業，這裡切成一頁要的：總表不帶各行業，選了職業才帶它那一種的
export interface OccupationSalaries {
  salaryYear: number
  comparisonSalaryYear: number
  occupations: {
    occupationName: string
    employeeCount: number
    averageAnnualSalaryNtd: number | null
    averageAnnualSalaryChange2yPct: number | null
    industries: { standardIndustryCode: string; standardIndustryName: string; employeeCount: number; averageAnnualSalaryNtd: number | null }[]
  }[]
}

// 調查是抽樣（約 1 萬家公司）：不到 100 人的不列，各行業的不到 1,000 人不列，數字起伏太大。這兩條是我們訂的，不是勞動部的規定
const LISTED_PEOPLE = 100
const INDUSTRY_PEOPLE = 1000
const RANGE_ROWS = 12

const industriesOf = (row: OccupationSalaries['occupations'][number]): OccupationIndustry[] => row.industries
  .flatMap(({ standardIndustryCode: code, standardIndustryName, employeeCount: people, averageAnnualSalaryNtd: pay }) => (pay === null || people < INDUSTRY_PEOPLE ? [] : [{ code, name: industryNameOf(code, standardIndustryName), pay, people }]))
  .sort((a, b) => b.pay - a.pay)

// slug 沒有對到回 null（那一頁 404）
export function occupationPageOf(source: OccupationSalaries, slug: string | null): OccupationPageData | null {
  const rows = source.occupations.flatMap((row) => {
    const named = occupationNameOf(row.occupationName)
    return named && row.averageAnnualSalaryNtd !== null && row.employeeCount >= LISTED_PEOPLE ? [{ row, named, pay: row.averageAnnualSalaryNtd }] : []
  }).sort((a, b) => b.pay - a.pay)
  const picked = slug === null ? undefined : rows.find(({ named }) => named[0] === slug)
  if (slug !== null && !picked) return null
  const occupations = rows.map(({ row, named: [code, name, words = ''], pay }): OccupationEntry => ({ slug: code, name, source: row.occupationName, words, pay, people: row.employeeCount, change: row.averageAnnualSalaryChange2yPct }))
  const ranges = picked ? [] : rows.map(({ row, named }) => ({ slug: named[0], people: row.employeeCount, all: industriesOf(row) }))
    .filter(({ all }) => all.length >= 5).sort((a, b) => b.people - a.people).slice(0, RANGE_ROWS)
    .map(({ slug: code, all }) => ({ slug: code, low: all.at(-1)!, high: all[0]! }))
    .sort((a, b) => (b.high.pay - b.low.pay) - (a.high.pay - a.low.pay))
  return { slug, payYear: source.salaryYear, comparedYear: source.comparisonSalaryYear, occupations, ranges, industries: picked ? industriesOf(picked.row) : [] }
}

// 一年更新一次
export const getOccupationSalaries = defineCachedFunction(
  async (): Promise<OccupationSalaries> => businessFetch<OccupationSalaries>('/macro/salaries-by-occupation'),
  { name: 'occupation-salaries', ...swrCache(TTL_STATIC, TTL_STATIC) }
)
