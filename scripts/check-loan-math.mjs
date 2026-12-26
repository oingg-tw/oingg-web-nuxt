// 安盈選貸的試算（app/utils/loan-math.ts）。Run: node scripts/check-loan-math.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { annualCostRate, installments, monthlyPayment, monthsText, payoffPlan } from '../app/utils/loan-math.ts'

assert.equal(Math.round(monthlyPayment(1e7, 2.6, 360)), 40034)
assert.equal(monthlyPayment(12000, 0, 12), 1000, '零利率')
assert.ok(Math.abs(installments(1e6, 60, 6).reduce((sum, payment) => sum + payment, 0) - monthlyPayment(1e6, 6, 60) * 60) < 0.01)

// 前 3 個月 0.01%、之後 6%：第 4 個月起照剩下的本金重算，全部折現回去就是本金（沒有費用、同一個利率時總費用年百分率＝利率）
const intro = installments(1e6, 60, 6, 3, 0.01)
assert.equal(intro.length, 60)
assert.ok(intro[2] < intro[3] && intro[3] === intro[59])
assert.equal(annualCostRate(3e5, installments(3e5, 60, 3), 0), 3)
// 台新公開的例子：30 萬、5 年、費用 9,000 元
assert.equal(annualCostRate(3e5, installments(3e5, 60, 2.88), 9000), 4.12)
assert.equal(annualCostRate(3e5, installments(3e5, 60, 15), 9000), 16.39)
assert.equal(annualCostRate(1e5, installments(1e5, 12, 0), 0), 0)

const card = { id: 1, balance: 5e4, ratePct: 15, minimum: 2500 }
const personal = { id: 2, balance: 6e5, ratePct: 6.5, minimum: monthlyPayment(6e5, 6.5, 60) }
const highFirst = payoffPlan([card, personal], 20000, [1, 2])
const lowFirst = payoffPlan([card, personal], 20000, [2, 1])
assert.ok(highFirst.interest < lowFirst.interest, '先還利率高的，利息比較少')
assert.ok(highFirst.clearedAt[1] < lowFirst.clearedAt[1])
assert.equal(highFirst.months, Math.max(highFirst.clearedAt[1], highFirst.clearedAt[2]))
// 只付最低：攤還的那筆剛好在原本的期數還完
assert.equal(payoffPlan([personal], personal.minimum, []).months, 60)
// 最低金額連利息都不夠：還不完
assert.equal(payoffPlan([{ id: 1, balance: 1e5, ratePct: 90, minimum: 5000 }], 5000, []), null)

assert.deepEqual([5, 12, 27, 0].map(monthsText), ['5 個月', '1 年', '2 年 3 個月', '0 個月'])
console.log('check-loan-math: ok')
