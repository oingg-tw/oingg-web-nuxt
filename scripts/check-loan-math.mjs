// 安盈選貸的試算（app/utils/loan-math.ts）。Run: node scripts/check-loan-math.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { annualCostRate, installments, monthlyPayment, monthsText, payoffPlan } from '../app/utils/loan-math.ts'
import { amountAnswer, amountTable, cardAnswer, cardBandName, inCardBand, mineOf, rateAnswer, rateTable } from '../app/utils/loan-averages.ts'
import { penaltyAnswer, penaltyRows, penaltyYears } from '../app/utils/loan-penalties.ts'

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

// 違約金：2025-09-30 版的真條款。一種方案、一種收取情況一列；最後一段之後是不收；不是一年一段的寫清楚每一段；沒有比率的寫原因，不寫免收
const tier = (fromMonth, toMonth, ratePct, trigger, base) => ({ fromMonth, toMonth, ratePct, trigger, base })
const yearly = (trigger, base, ...rates) => rates.map((rate, i) => tier(i * 12 + 1, (i + 1) * 12, rate, trigger, base))
const bank = (bankName, mortgagePlans, mortgagePlansMissingReason = null) => ({ bankName, mortgagePlans, mortgagePlansMissingReason, mortgageTerms: '', autoLoanTerms: null, personalLoanTerms: null })
const penalties = { asOf: '2025-09-30', entries: [
  bank('元大銀行', [{ planName: null, tiers: [...yearly('full_repayment', 'prepaid_principal', 1.5, 1.25, 1), ...yearly('partial_repayment', 'prepaid_principal', 1, 0.75, 0.5)] }]),
  bank('中國信託銀行', [{ planName: '一般利率房貸', tiers: [tier(1, null, 0, null, null)] }, { planName: '優惠利率房貸', tiers: yearly('lien_release', 'original_loan_amount', 1, 0.8, 0.6) }]),
  bank('凱基銀行', [{ planName: '限制清償期間一年', tiers: [tier(1, 6, 2, 'lien_release', 'outstanding_principal'), tier(7, 12, 1.5, 'lien_release', 'outstanding_principal')] }]),
  bank('兆豐銀行', [{ planName: null, tiers: yearly('any_prepayment', 'prepaid_principal', 1, 0.5) }]),
  bank('永豐銀行', [{ planName: null, tiers: yearly('full_repayment', 'principal_repaid_in_3_months_before_release', 1.5, 1, 0.5) }]),
  bank('台新銀行', [], 'source_error')
] }
assert.equal(penaltyYears(penalties), 3)
assert.deepEqual(penaltyRows(penalties).map(row => [row.bank, row.plan, row.note, row.years.join(' ')]), [
  ['元大銀行', null, '全部還清才收，照提前還的本金算', '1.5% 1.25% 1%'],
  ['元大銀行', null, '只還一部分時，照提前還的本金算', '1% 0.75% 0.5%'],
  ['中國信託銀行', '一般利率房貸', '隨時可以還，不收違約金', '不收 不收 不收'],
  ['中國信託銀行', '優惠利率房貸', '還清並塗銷抵押才收，照當初借的金額算', '1% 0.8% 0.6%'],
  ['凱基銀行', '限制清償期間一年', '還清並塗銷抵押才收，照還清時剩下的本金算，第 1～6 個月 2%、第 7～12 個月 1.5%', '2%／1.5% 不收 不收'],
  ['兆豐銀行', null, '還一部分就收，照提前還的本金算', '1% 0.5% 不收'],
  ['永豐銀行', null, '全部還清才收，照還清前三個月還的本金算', '1.5% 1% 0.5%'],
  ['台新銀行', null, '來源沒有資料，不代表免收', '－ － －']
])
assert.equal(penaltyAnswer(penalties), '5 家銀行有寫比率：第一年收 1% 到 2%，最多的是 1%，滿 3 年就不收。這是 2025-09-30 的條款，以你的契約為準。')
assert.equal(penaltyAnswer(null), '')

// 跟別人比：2026-10 的真數字。房貸最年輕的一組叫 20～30 歲，跟 30 歲以下同一列；金額千元換成萬元
const ages = (codes, rates) => codes.map((ageGroup, index) => ({ ageGroup, averageRatePct: rates[index] }))
const statistics = {
  balancesByAge: [
    { loanType: 'mortgage', yearMonth: '2026-09', ageGroups: ages(['age_20_30', 'age_30_40', 'age_40_50', 'age_50_60', 'age_60_over'], [2.25, 2.25, 2.31, 2.36, 2.44]) },
    { loanType: 'personal_loan', yearMonth: '2026-10', ageGroups: ages(['age_30_under', 'age_30_40', 'age_40_50', 'age_50_60', 'age_60_over'], [8.48, 6.98, 6.56, 6.27, null]) }
  ],
  balancePerBorrower: [
    { loanType: 'mortgage', yearMonth: '2026-10', p25Amount: 1732, medianAmount: 4463, p75Amount: 8229 },
    { loanType: 'student_loan', yearMonth: '2026-10', p25Amount: 79, medianAmount: 158, p75Amount: 274 },
    { loanType: 'total', yearMonth: '2026-10', p25Amount: 389, medianAmount: 1493, p75Amount: 5970 }
  ]
}
const rates = rateTable(statistics)
assert.equal(rates.months, '房貸 2026-09，信貸 2026-10')
assert.deepEqual([rates.rows[0], rates.rows[4]], [{ name: '30 歲以下', cells: [2.25, 8.48] }, { name: '60 歲以上', cells: [2.44, null] }])
assert.equal(rateAnswer(rates), '各年齡的平均利率：房貸 2.25%～2.44%，信貸 6.27%～8.48%。')
const amounts = amountTable(statistics)
assert.equal(amounts.months, '2026-10')
assert.deepEqual(amounts.columns.map(column => column.name), ['房貸', '學貸'], '全部貸款不是一種貸款，不列')
assert.equal(amountAnswer(amounts), '有房貸的人，一半還欠不到 446 萬元；學貸是 16 萬元。')
const cardRates = { yearMonth: '2026-10', entries: [{ rateFromPct: 6, rateToPct: 8, sharePct: 37.19 }, { rateFromPct: 12, rateToPct: 14, sharePct: 8.06 }, { rateFromPct: 14, rateToPct: null, sharePct: 15.27 }] }
assert.equal(cardAnswer(cardRates), '2026-10 最多的一級是 6%～8%，占 37.19%；14% 以上的占 15.27%。')
assert.deepEqual([8, 12, 14, 15].map(rate => cardRates.entries.filter(entry => inCardBand(entry, rate)).map(cardBandName).join()), ['', '12%～14%', '14% 以上', '14% 以上'])
// 兩筆信貸：欠款加總，利率照欠款加權；利率空著的不拉低平均
const loan = (kind, balance, ratePct) => ({ id: 1, kind, balance, ratePct, years: 5 })
assert.deepEqual(mineOf([loan('personal_loan', 30, 6), loan('personal_loan', 10, 10), loan('personal_loan', 5, ''), loan('mortgage', '', 2)], 'personal_loan'), { ratePct: 7, balance: 45 })
assert.deepEqual(mineOf([loan('mortgage', '', 2)], 'mortgage'), { ratePct: null, balance: null })
console.log('check-loan-math: ok')
