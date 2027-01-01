import type { PublicPayGrade, PublicPayPage, PublicPayType } from '#shared/types/public-pay'

// 公務員、警察、老師、軍人一個月領多少（2027-01-01，使用者看過設計選橫條：「橫條更直觀，因為縱軸很好找自己」；設計 https://claude.ai/artifact/VKy71NFbBo1Fz5VoJyXtCs）。
// 上游一次給全部，這裡切成一種人一頁，名稱換成平常的說法
export interface PublicPaySource {
  effectiveFrom: string
  publicServantCountYear: number
  publicEmployeeTypes: {
    publicEmployeeType: string
    // 由低到高
    grades: {
      gradeName: string
      publicServantCount: number | null
      averageServiceYears: number | null
      monthlySupervisoryAllowanceNtd: number | null
      paySteps: { monthlyBaseSalaryNtd: number; monthlyProfessionalAllowanceNtd: number | null; monthlyBasePlusAllowanceNtd: number | null }[]
    }[]
  }[]
}

const TYPES: Record<PublicPayType, string[]> = {
  'civil-servant': ['civil_servant'],
  'police-officer': ['police'],
  teacher: ['school_teacher', 'university_teacher'],
  soldier: ['volunteer_military']
}
const DEGREES: Record<string, string> = { 學士: '大學畢業' }

function named(type: string, name: string): Pick<PublicPayGrade, 'name' | 'group' | 'groupTitle'> {
  if (type === 'civil_servant') return { name: name.replace('第', ''), group: name.slice(0, 2), groupTitle: null }
  if (type === 'police') return { name, group: name.slice(0, 2), groupTitle: null }
  if (type === 'volunteer_military') return { name, group: name.endsWith('兵') ? '士兵' : name.includes('士') ? '士官' : name.at(-1)!, groupTitle: null }
  const title = type === 'school_teacher' ? '國小到高中' : '大學'
  return { name: DEGREES[name] ?? name, group: title, groupTitle: title }
}

// 沒有這一種回 null（那一頁 404）
export function publicPayPageOf(source: PublicPaySource, type: string): PublicPayPage | null {
  if (!Object.hasOwn(TYPES, type)) return null
  const gradesOf = (types: string[]) => types.flatMap(key => (source.publicEmployeeTypes.find(({ publicEmployeeType }) => publicEmployeeType === key)?.grades ?? []).flatMap((row): PublicPayGrade[] => {
    const steps = row.paySteps.flatMap(({ monthlyBaseSalaryNtd: base, monthlyProfessionalAllowanceNtd: allowance, monthlyBasePlusAllowanceNtd: total }) => (allowance === null || total === null ? [] : [{ base, allowance, total }]))
    // 沒有加給資料的不列，只畫俸額會看起來很低（兩級上將）
    return steps.length ? [{ ...named(key, row.gradeName), steps, supervisor: row.monthlySupervisoryAllowanceNtd, people: row.publicServantCount, serviceYears: row.averageServiceYears }] : []
  }))
  // 現在沒有人的官階不列（警佐四階）
  const grades = gradesOf(TYPES[type as PublicPayType]).filter(grade => grade.people !== 0).reverse()
  const reference = (label: string, from: PublicPayType, name: string) => {
    const grade = gradesOf(TYPES[from]).find(row => row.name === name)
    return grade ? [{ label, pays: grade.steps.map(({ total }) => total) }] : []
  }
  return {
    type: type as PublicPayType, effectiveFrom: source.effectiveFrom, peopleYear: grades.some(grade => grade.people !== null) ? source.publicServantCountYear : null, grades,
    references: [...reference('老師・大學畢業', 'teacher', '大學畢業'), ...reference('公務員・高考', 'civil-servant', '薦任六職等'), ...reference('公務員・普考', 'civil-servant', '委任三職等')]
  }
}

// 調薪才會變，可是三讀後會換成新金額、可能追溯：最多用半天的舊值
export const getPublicPay = defineCachedFunction(
  async (): Promise<PublicPaySource> => businessFetch<PublicPaySource>('/macro/public-employee-pay'),
  { name: 'public-pay', ...swrCache(TTL_DAILY, TTL_DAILY) }
)
