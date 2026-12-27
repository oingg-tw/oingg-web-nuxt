import type { LoanKind, MyLoan } from './my-loans'

// 安盈選貸 /loan 的「跟別人比」（2026-12-28）：各年齡的平均利率、每個人還欠多少、信用卡利率的分布，業務中台 GET /loans/borrower-statistics 與
// /loans/credit-card-rates（聯合徵信中心）。來源只有平均與三個分位，不寫「第幾名」。scripts/check-loan-math.mjs 檢查
export interface BorrowerStatistics {
  balancesByAge: { loanType: string; yearMonth: string; ageGroups: { ageGroup: string; averageRatePct: number | null }[] }[]
  balancePerBorrower: { loanType: string; yearMonth: string; p25Amount: number | null; medianAmount: number | null; p75Amount: number | null }[]
}
export interface CreditCardRates {
  yearMonth: string | null
  entries: { rateFromPct: number; rateToPct: number | null; sharePct: number }[]
}
export interface AverageTable {
  columns: { kind: LoanKind; name: string }[]
  rows: { name: string; cells: (number | null)[] }[]
  // 「房貸 2026-09，信貸、車貸 2026-10」；都同一個月只寫月份
  months: string
}

const KIND_NAMES = { mortgage: '房貸', personal_loan: '信貸', auto_loan: '車貸', student_loan: '學貸' } as const
type BorrowedKind = keyof typeof KIND_NAMES
const isBorrowed = (kind: string): kind is BorrowedKind => kind in KIND_NAMES

// 最年輕的一組，房貸是 20～30 歲、其他是 30 歲以下，放在同一列
const AGES: { name: string; codes: string[] }[] = [
  { name: '30 歲以下', codes: ['age_20_30', 'age_30_under'] },
  { name: '30～40 歲', codes: ['age_30_40'] },
  { name: '40～50 歲', codes: ['age_40_50'] },
  { name: '50～60 歲', codes: ['age_50_60'] },
  { name: '60 歲以上', codes: ['age_60_over'] }
]

function monthsOfKinds(items: { loanType: string; yearMonth: string }[]): string {
  const months = [...new Set(items.map(item => item.yearMonth))].sort()
  if (months.length < 2) return months[0] ?? ''
  return months.map(month => `${items.filter(item => item.yearMonth === month).map(item => KIND_NAMES[item.loanType as BorrowedKind]).join('、')} ${month}`).join('，')
}

const columnsOf = (items: { loanType: string }[]) => items.map(({ loanType }) => ({ kind: loanType as BorrowedKind, name: KIND_NAMES[loanType as BorrowedKind] }))

export function rateTable(data: BorrowerStatistics): AverageTable {
  const items = data.balancesByAge.filter(item => isBorrowed(item.loanType))
  return {
    columns: columnsOf(items),
    rows: AGES.map(({ name, codes }) => ({ name, cells: items.map(item => item.ageGroups.find(group => codes.includes(group.ageGroup))?.averageRatePct ?? null) })),
    months: monthsOfKinds(items)
  }
}

// 來源是千元，頁面用萬元
export function amountTable(data: BorrowerStatistics): AverageTable {
  const items = data.balancePerBorrower.filter(item => isBorrowed(item.loanType))
  const row = (name: string, key: 'p25Amount' | 'medianAmount' | 'p75Amount') => ({ name, cells: items.map(item => (item[key] === null ? null : item[key] / 10)) })
  return {
    columns: columnsOf(items),
    rows: [row('四分之一的人不到', 'p25Amount'), row('一半的人不到', 'medianAmount'), row('四分之三的人不到', 'p75Amount')],
    months: monthsOfKinds(items)
  }
}

export function rateAnswer({ columns, rows }: AverageTable): string {
  const ranges = columns.flatMap(({ name }, index) => {
    const rates = rows.map(row => row.cells[index] ?? null).filter(rate => rate !== null)
    return rates.length ? [`${name} ${Math.min(...rates).toFixed(2)}%～${Math.max(...rates).toFixed(2)}%`] : []
  })
  return ranges.length ? `各年齡的平均利率：${ranges.join('，')}。` : ''
}

export function amountAnswer({ columns, rows }: AverageTable): string {
  const [first, ...rest] = columns.flatMap(({ name }, index) => (rows[1]?.cells[index] == null ? [] : [{ name, amount: `${Math.round(rows[1].cells[index])} 萬元` }]))
  if (!first) return ''
  return `有${first.name}的人，一半還欠不到 ${first.amount}${rest.length ? '；' : ''}${rest.map(({ name, amount }, index) => `${name}${index ? ' ' : '是 '}${amount}`).join('，')}。`
}

// 來源的欄名是「0-2」到「14 以上」，剛好 14% 在最後一級：每一級含下限、不含上限
export const cardBandName = ({ rateFromPct, rateToPct }: CreditCardRates['entries'][number]): string => (rateToPct === null ? `${rateFromPct}% 以上` : `${rateFromPct}%～${rateToPct}%`)
export const inCardBand = ({ rateFromPct, rateToPct }: CreditCardRates['entries'][number], ratePct: number): boolean => ratePct >= rateFromPct && (rateToPct === null || ratePct < rateToPct)

export function cardAnswer({ entries, yearMonth }: CreditCardRates): string {
  const last = entries.at(-1)
  if (!last) return ''
  const most = entries.reduce((a, b) => (b.sharePct > a.sharePct ? b : a))
  return `${yearMonth ? `${yearMonth} ` : ''}最多的一級是 ${cardBandName(most)}，占 ${most.sharePct.toFixed(2)}%${most === last ? '' : `；${cardBandName(last)}的占 ${last.sharePct.toFixed(2)}%`}。`
}

// 讀者自己的：同一種有好幾筆，欠款加總（來源也是同一個人先加總），利率照欠款加權；沒填完的那一筆不算
export function mineOf(loans: readonly MyLoan[], kind: LoanKind): { ratePct: number | null; balance: number | null } {
  const own = loans.filter((loan): loan is MyLoan & { balance: number } => loan.kind === kind && typeof loan.balance === 'number' && loan.balance > 0)
  if (!own.length) return { ratePct: null, balance: null }
  const rated = own.filter((loan): loan is typeof loan & { ratePct: number } => typeof loan.ratePct === 'number')
  const base = rated.reduce((sum, loan) => sum + loan.balance, 0)
  return { ratePct: base ? rated.reduce((sum, loan) => sum + loan.balance * loan.ratePct, 0) / base : null, balance: own.reduce((sum, loan) => sum + loan.balance, 0) }
}
