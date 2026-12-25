// 金融卡片（app/utils/financial-profile.ts）：標籤、淨收益組成（有負的就不畫比例條）、旗下銀行的寫法、集團資本適足率、卡片前的一句。
// 樣本是 2026-11-29 DEV GET /stocks/{symbol}/financial-profile 的真實回應（2882 壽險型、2886 銀行型、2889 票券型、2834 銀行、6005 證券商）。
// Run: node scripts/check-financial-profile.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { fixedRateText } from '../shared/utils/number-format.ts'
import { nullReasonShortText } from '../app/utils/metric-null-reason.ts'

Object.assign(globalThis, { fixedRateText, nullReasonShortText })
const { compositionDrawable, compositionParts, compositionWindow, financialAnswer, financialKindText, financialRows, financialTag, groupCapital, hasFinancialCard } = await import('../app/utils/financial-profile.ts')

const part = (amount, sharePct) => ({ amount, sharePct })
const none = { amount: null, sharePct: null }
const holding = (symbol, value, shares, composition) => ({ symbol, reportingFormat: 'financial_holding', financialHoldingType: { value, nullReason: null, fiscalYear: 2026, fiscalQuarter: 2, shares }, netRevenueComposition: composition })
const p2882 = holding('2882', 'insurance', { bank: 32.89, insurance: 58.79, securities: 5.03, bills: 0, other: 3.29 }, { nullReason: null, fromYear: 2026, fromQuarter: 1, toYear: 2026, toQuarter: 2, quarters: 2, netRevenue: 160873077, interest: part(156767657, 97.45), feesAndCommissions: part(25951683, 16.13), insurance: part(25595988, 15.91), investmentTradingAndOther: part(-47442251, -29.49) })
const p2886 = holding('2886', 'bank', { bank: 75.38, insurance: 2.38, securities: 13.07, bills: 7.94, other: 1.23 }, { nullReason: null, fromYear: 2026, fromQuarter: 1, toYear: 2026, toQuarter: 3, quarters: 3, netRevenue: 71076533, interest: part(32642054, 45.93), feesAndCommissions: part(15093340, 21.24), insurance: part(1069772, 1.51), investmentTradingAndOther: part(22271367, 31.33) })
const p2889 = holding('2889', 'bills', { bank: 0, insurance: 0, securities: 43.59, bills: 53.7, other: 2.71 }, { nullReason: null, fromYear: 2026, fromQuarter: 1, toYear: 2026, toQuarter: 3, quarters: 3, netRevenue: 11105004, interest: part(1616072, 14.55), feesAndCommissions: part(5076698, 45.72), insurance: part(0, 0), investmentTradingAndOther: part(4412234, 39.73) })
const p2883 = holding('2883', 'conglomerate', { bank: 13.6, insurance: 38.4, securities: 45.8, bills: 0, other: 2.2 }, p2886.netRevenueComposition)
const noType = { value: null, nullReason: 'not_applicable_industry', fiscalYear: null, fiscalQuarter: null, shares: null }
const p2834 = { symbol: '2834', reportingFormat: 'bank', financialHoldingType: noType, netRevenueComposition: { nullReason: null, fromYear: 2025, fromQuarter: 4, toYear: 2026, toQuarter: 3, quarters: 4, netRevenue: 36843645, interest: part(22596119, 61.33), feesAndCommissions: part(6879844, 18.67), insurance: none, investmentTradingAndOther: part(7367682, 20) } }
const p6005 = { symbol: '6005', reportingFormat: 'securities_firm', financialHoldingType: noType, netRevenueComposition: { nullReason: 'not_applicable_industry', fromYear: null, fromQuarter: null, toYear: null, toQuarter: null, quarters: 0, netRevenue: null, interest: none, feesAndCommissions: none, insurance: none, investmentTradingAndOther: none } }

// 有沒有卡片、標籤、問句的叫法
assert.deepEqual([p2882, p2886, p2889, p2834, p6005].map(hasFinancialCard), [true, true, true, true, false])
assert.deepEqual([p2882, p2886, p2889, p2883, p2834].map(financialTag), ['壽險型', '銀行型', '票券型', '綜合型', '銀行'])
assert.deepEqual([p2882, p2834, p6005].map(financialKindText), ['金控', '銀行', '證券商'])
// 華票用銀行的格式申報，它是票券公司（2026-12-23）
assert.equal(financialKindText({ symbol: '2820', reportingFormat: 'bank' }), '票券公司')

// 組成：銀行沒有保險那一項；有負的一項就不畫比例條；期間
assert.deepEqual(compositionParts(p2834).map(item => item.label), ['利息', '手續費', '投資、交易與其他'])
assert.equal(compositionDrawable(compositionParts(p2886)), true)
assert.equal(compositionDrawable(compositionParts(p2882)), false)
assert.deepEqual(compositionParts(p6005), [])
assert.deepEqual([p2882, p2886, p2834].map(compositionWindow), ['2026 Q1～Q2', '2026 Q1～Q3', '2025 Q4～2026 Q3'])

// 列：金控的逾放比與覆蓋率寫旗下銀行（兩家以上寫合計），銀行自己的不加字、多一列資本適足率；整支不適用的不列
const latest = (value, extra = {}) => ({ value, nullReason: null, period: '2026 Q3', ...extra })
const metrics = { groupCapitalAdequacyRatio: { value: 127.5, nullReason: null, period: '2026 Q2' }, bankCarRatio: latest(14.3), bankNplRatio: latest(0.16, { bankNames: ['兆豐銀行'] }), bankNplCoverageRatio: latest(981.57, { bankNames: ['兆豐銀行'] }), roe: latest(9.96) }
assert.deepEqual(financialRows(p2886, metrics).map(row => `${row.label} ${row.value}`), ['逾放比（旗下銀行） 0.16%', '覆蓋率（旗下銀行） 981.57%', 'ROE（近四季） 9.96%'])
const twoBanks = { ...metrics, bankNplRatio: latest(0.2, { bankNames: ['台北富邦銀行', '富邦華一銀行'] }) }
assert.equal(financialRows(p2886, twoBanks)[0].label, '逾放比（旗下銀行合計）')
assert.deepEqual(financialRows(p2834, metrics).map(row => row.label), ['資本適足率', '逾放比', '覆蓋率', 'ROE（近四季）'])
// 新加的三列（2026-12-25）：有數字才列，金控近四季算不出來的只多存放比
const extended = { ...metrics, bankCreditCostRatio: latest(0.1), bankLoanToDepositRatio: latest(84.44), bankCostToIncomeRatio: latest(48.86) }
assert.deepEqual(financialRows(p2834, extended).map(row => `${row.label} ${row.value}`).slice(3, 6), ['呆帳費用率（近四季） 0.10%', '存放比 84.44%', '成本收入比（近四季） 48.86%'])
const unavailable = { value: null, nullReason: 'reporting_basis_changed', period: '2026 Q3' }
assert.deepEqual(financialRows(p2886, { ...extended, bankCreditCostRatio: unavailable, bankCostToIncomeRatio: unavailable }).map(row => row.label), ['逾放比（旗下銀行）', '覆蓋率（旗下銀行）', '存放比', 'ROE（近四季）'])
const noBank = { ...metrics, bankNplRatio: { value: null, nullReason: 'not_applicable_industry', period: null }, bankNplCoverageRatio: { value: null, nullReason: null, period: null } }
assert.deepEqual(financialRows(p2889, noBank).map(row => row.label), ['ROE（近四季）'])
// 國票金的真實情況：原因是 missing_input 而不是不適用，但沒有 bankNames，也不列
const noBankMissing = { ...metrics, bankNplRatio: { value: null, nullReason: 'missing_input', period: '2026 Q3' }, bankNplCoverageRatio: { value: null, nullReason: 'missing_input', period: '2026 Q3' } }
assert.deepEqual(financialRows(p2889, noBankMissing).map(row => row.label), ['ROE（近四季）'])
assert.deepEqual(financialRows(p2834, noBankMissing).map(row => row.value).slice(1, 3), ['無法計算', '無法計算'])

// 集團資本適足率：只有金控
assert.deepEqual(groupCapital(p2886, metrics), { value: 127.5, period: '2026 Q2' })
assert.equal(groupCapital(p2834, metrics), null)

// 卡片前的一句：數字，不寫好壞；至多 80 字
const answers = [p2882, p2886, p2889, p2883, p2834].map(financialAnswer)
assert.deepEqual(answers, [
  '壽險型金控：子公司的獲利有 58.79% 來自保險。',
  '銀行型金控：子公司的獲利有 75.38% 來自銀行。',
  '票券型金控：子公司的獲利有 53.70% 來自票券。',
  '綜合型金控：子公司的獲利 證券 45.80%、保險 38.40%，沒有一類過半。',
  '淨收益（2025 Q4～2026 Q3）有 61.33% 來自利息。'
])
for (const answer of answers) assert.ok([...answer].length <= 80, answer)
assert.equal(financialAnswer(p6005), null)

console.log('PASS: financial profile')
