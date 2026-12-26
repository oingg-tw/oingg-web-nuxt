// 安盈選貸（/loan）的試算：本息平均攤還、總費用年百分率、好幾筆貸款的還款順序。純函式，scripts/check-loan-math.mjs 直接載入。
// 金額是元、利率是年利率的百分比（2.6 就是 2.6%）、期數是月

// 本息平均攤還的每月付款
export const monthlyPayment = (principal: number, ratePct: number, months: number): number =>
  (ratePct ? principal * (ratePct / 1200) / (1 - (1 + ratePct / 1200) ** -months) : principal / months)

// 每一期付多少：前幾個月有優惠利率時，優惠結束那個月照剩下的本金與期數重算
export function installments(principal: number, months: number, ratePct: number, introMonths = 0, introRatePct = 0): number[] {
  const payments: number[] = []
  let balance = principal
  let payment = 0
  for (let month = 0; month < months; month++) {
    const rate = month < introMonths ? introRatePct : ratePct
    if (month === 0 || month === introMonths) payment = monthlyPayment(balance, rate, months - month)
    balance -= payment - balance * rate / 1200
    payments.push(payment)
  }
  return payments
}

// 總費用年百分率：把一次收的費用也算進去的年利率，銀行廣告的算法（月內部報酬率 × 12），兩位小數。
// 用台新公開的例子核對過：30 萬、5 年、費用 9,000 元，2.88% 是 4.12%、15% 是 16.39%
export function annualCostRate(principal: number, payments: readonly number[], fee: number): number {
  const excess = (monthly: number) => payments.reduce((sum, payment, index) => sum + payment / (1 + monthly) ** (index + 1), 0) - (principal - fee)
  if (excess(0) <= 0) return 0
  let low = 0
  let high = 1
  for (let step = 0; step < 60; step++) {
    const middle = (low + high) / 2
    if (excess(middle) > 0) low = middle
    else high = middle
  }
  return Math.round(low * 1200 * 100) / 100
}

export interface PayoffLoan { id: number; balance: number; ratePct: number; minimum: number }
export interface PayoffResult { months: number; interest: number; clearedAt: Record<number, number> }

// 每個月拿出 budget 元：每一筆先付最低，剩下的照 order 加在第一筆還沒還清的上面，還清一筆就往下一筆。budget 只夠最低時＝每筆各還各的。
// 100 年還不完（最低金額連利息都付不夠）回 null
export function payoffPlan(loans: readonly PayoffLoan[], budget: number, order: readonly number[]): PayoffResult | null {
  const balances = new Map(loans.map(loan => [loan.id, loan.balance]))
  const clearedAt: Record<number, number> = {}
  let interest = 0
  for (let month = 1; month <= 1200; month++) {
    let left = budget
    const pay = (id: number, amount: number) => {
      const paid = Math.min(balances.get(id)!, amount)
      balances.set(id, balances.get(id)! - paid)
      left -= paid
    }
    for (const loan of loans) {
      const charge = balances.get(loan.id)! * loan.ratePct / 1200
      interest += charge
      balances.set(loan.id, balances.get(loan.id)! + charge)
      pay(loan.id, loan.minimum)
    }
    for (const id of order) if (left > 0) pay(id, left)
    for (const [id, balance] of balances) if (balance < 0.5) clearedAt[id] ??= month
    if (Object.keys(clearedAt).length === loans.length) return { months: month, interest: Math.round(interest), clearedAt }
  }
  return null
}

// 27 → 2 年 3 個月
export function monthsText(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return [years && `${years} 年`, (rest || !years) && `${rest} 個月`].filter(Boolean).join(' ')
}
