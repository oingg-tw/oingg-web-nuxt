// 讀者填的貸款（安盈選貸 /loan）。金額用萬元（貸款都這樣講），一次收的費用用元；清空的欄位是 ''
export type LoanKind = 'mortgage' | 'personal_loan' | 'auto_loan' | 'student_loan' | 'card'
export type LoanInput = number | ''
export interface MyLoan { id: number; kind: LoanKind; balance: LoanInput; ratePct: LoanInput; years: LoanInput }
export interface LoanOffer { ratePct: LoanInput; fee: LoanInput; introMonths: LoanInput; introRatePct: LoanInput }
export interface MyLoans {
  loans: MyLoan[]
  // 每個月總共能還多少（元）；null 是還沒填過，頁面先放最低金額加五千
  budget: LoanInput | null
  offer: { amount: LoanInput; years: LoanInput; plans: [LoanOffer, LoanOffer] }
}

// 每一種的例子：第一次來先放的三筆，以及輸入框的提示字（「例如 600」）
export const LOAN_KINDS: Record<LoanKind, { name: string; balance: number; ratePct: number; years: LoanInput }> = {
  mortgage: { name: '房貸', balance: 600, ratePct: 2.6, years: 20 },
  personal_loan: { name: '信貸', balance: 60, ratePct: 7.5, years: 5 },
  auto_loan: { name: '車貸', balance: 50, ratePct: 4, years: 4 },
  student_loan: { name: '學貸', balance: 16, ratePct: 1.8, years: 6 },
  // 信用卡沒有期數，每個月至少繳欠款的 5%
  card: { name: '信用卡', balance: 5, ratePct: 12, years: '' }
}

export const newLoan = (kind: LoanKind, id: number): MyLoan => ({ id, kind, balance: '', ratePct: '', years: '' })

export const exampleLoan = (kind: LoanKind, id: number): MyLoan => {
  const { balance, ratePct, years } = LOAN_KINDS[kind]
  return { id, kind, balance, ratePct, years }
}

export const exampleLoans = (): MyLoans => ({
  loans: [exampleLoan('mortgage', 1), exampleLoan('personal_loan', 2), exampleLoan('card', 3)],
  budget: null,
  offer: { amount: 30, years: 5, plans: [{ ratePct: 6.5, fee: 9000, introMonths: 1, introRatePct: 0.01 }, { ratePct: 6.2, fee: 3000, introMonths: '', introRatePct: '' }] }
})

// 欄位的值 → 算得下去的數字：空的、負的當 0
export const amountOf = (value: LoanInput | null): number => (typeof value === 'number' && value > 0 ? value : 0)

const monthsOf = (years: LoanInput): number => Math.max(1, Math.round(amountOf(years) * 12))

// null 是還沒填完、算不出來。空的利率不是 0%：當 0 算，利息會少算，也會排到最後才還
export interface LoanFigures { id: number; name: string; balance: number; ratePct: number; interest: number | null; minimum: number | null }

// 一筆貸款這個月的利息與每月至少要還的錢（元）。信用卡是估的：各家算法不同，用欠款的 5%、至少 1,000 元
export function loanFigures({ id, kind, balance: tenThousands, ratePct: rate, years }: MyLoan): LoanFigures {
  const balance = amountOf(tenThousands) * 10000
  const ratePct = amountOf(rate)
  const known = balance > 0 && rate !== ''
  const minimum = !known || (kind !== 'card' && !amountOf(years)) ? null : kind === 'card' ? Math.min(balance, Math.max(1000, balance * 0.05)) : monthlyPayment(balance, ratePct, monthsOf(years))
  return { id, name: LOAN_KINDS[kind].name, balance, ratePct, interest: known ? balance * ratePct / 1200 : null, minimum }
}

export interface OfferFigures { apr: number; total: number; first: number; later: number; introMonths: number }

// 一個方案：總費用年百分率、每月付、全部付完（含費用）。amount 是元；優惠的月數與利率兩格都填了才算有優惠
export function offerFigures({ ratePct, fee, introMonths, introRatePct }: LoanOffer, amount: number, years: LoanInput): OfferFigures {
  const months = monthsOf(years)
  const intro = introRatePct === '' ? 0 : Math.min(months - 1, Math.round(amountOf(introMonths)))
  const payments = installments(amount, months, amountOf(ratePct), intro, amountOf(introRatePct))
  return {
    apr: annualCostRate(amount, payments, amountOf(fee)),
    total: payments.reduce((sum, payment) => sum + payment, 0) + amountOf(fee),
    first: payments[0]!,
    later: payments[intro]!,
    introMonths: intro
  }
}

// 存在瀏覽器裡的舊資料：形狀對才用，不對就當沒有
export function savedLoans(text: string | null): MyLoans | null {
  try {
    const saved = JSON.parse(text ?? 'null') as MyLoans | null
    const loans = saved?.loans
    return Array.isArray(loans) && loans.every(loan => loan?.kind in LOAN_KINDS) && saved?.offer?.plans?.length === 2 ? saved : null
  } catch {
    return null
  }
}
