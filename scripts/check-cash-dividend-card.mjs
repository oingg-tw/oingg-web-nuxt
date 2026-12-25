// 指標速覽的現金股利卡片（app/utils/cash-dividend-card.ts，2026-12-21）：七列、數字與灰字、連續配息頂到資料起點寫「以上」、沒有數字的寫原因、
// 填權息天數的灰字寫從哪一天算起（不是今年的帶年份）。
// 數字是 2026-12-21 DEV 的中華電與台積電。Run: node scripts/check-cash-dividend-card.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { minusSign } from '../shared/utils/number-format.ts'
import { nullReasonShortText, screenerNullText } from '../app/utils/metric-null-reason.ts'
import { dayInYear } from '../app/utils/dividend-event.ts'

// 今天固定在 2026-12-21（台北），看年份怎麼寫
Object.assign(globalThis, { minusSign, nullReasonShortText, screenerNullText, dayInYear, holdingsTaipeiDate: () => '2026-12-21' })
const { CASH_DIVIDEND_FIELDS, cashDividendFacts } = await import('../app/utils/cash-dividend-card.ts')

const cell = (value, extra = {}) => ({ value, nullReason: null, ...extra })
const cht = {
  'liveCashDividendYield.EOD': cell(3.01),
  'liveDividendPerShare.EOD': cell(5.2),
  'dividendDistributionCount.TTM': cell(1, { fiscalYear: 2026 }),
  'consecutiveDividendYears.FY': cell(13, { fiscalYear: 2025, isLowerBound: true }),
  'dividendPayoutRatio.FY': cell(104.21, { fiscalYear: 2025 }),
  'dividendCoverageRatio.5Y_FY': cell(1.21, { fiscalYear: 2025 }),
  'dividendGrowthRate.5Y_FY': cell(3.85, { fiscalYear: 2025 }),
  'exDividendFillDays.EOD': cell(12),
  'latestExDividendDate.EOD': cell('2026-07-09')
}
const rows = facts => facts.map(fact => [fact.label, fact.value, fact.note ?? null, fact.to])

assert.equal(CASH_DIVIDEND_FIELDS.length, 9)
for (const field of CASH_DIVIDEND_FIELDS) assert.ok(field in cht, `${field} 在樣本裡`)

assert.deepEqual(rows(cashDividendFacts(cht, '2412')), [
  ['現金殖利率', '3.01%', null, '/stock/2412/dividend'],
  ['近一年現金股利', '5.2 元', '配 1 次', '/stock/2412/dividend'],
  ['連續配息', '13 年以上', null, '/stock/2412/dividend'],
  ['盈餘發放率', '104.21%', '2025 年度', '/stock/2412/dividend-payout-ratio'],
  ['現金流量股利\n保障倍數', '1.21 倍', '近 5 年', '/stock/2412/dividend-coverage-ratio'],
  ['股利成長率', '3.85%', '近 5 年', '/stock/2412/dividend'],
  ['填權息天數', '12 個交易日', '7/9 除權息', '/stock/2412/dividend-fill']
])

// 不是今年的除權息日帶年份；還沒填回的也寫它從哪一天算起
assert.equal(cashDividendFacts({ ...cht, 'latestExDividendDate.EOD': cell('2025-12-10') }, '2330')[6].note, '2025/12/10 除權息')
assert.deepEqual(rows(cashDividendFacts({ ...cht, 'exDividendFillDays.EOD': cell(null, { nullReason: 'ex_dividend_not_filled' }), 'latestExDividendDate.EOD': cell('2026-07-16') }, '6488'))[6].slice(1, 3), ['尚未填權息', '7/16 除權息'])

// 沒頂到資料起點的照寫年數；每股股利最多四位小數；負的用「−」
const young = cashDividendFacts({
  ...cht,
  'liveDividendPerShare.EOD': cell(7.00000137),
  'dividendDistributionCount.TTM': cell(4),
  'consecutiveDividendYears.FY': cell(6, { fiscalYear: 2025 }),
  'dividendGrowthRate.5Y_FY': cell(-12.5, { fiscalYear: 2025 })
}, '6669')
assert.equal(young[1].value, '7 元')
assert.equal(young[1].note, '配 4 次')
assert.equal(young[2].value, '6 年')
assert.equal(young[5].value, '−12.5%')

// 沒有數字：歷史不夠長寫「未滿 5 年」、灰字不重複「近 5 年」；還沒填回寫「尚未填權息」、讀不到除權息日時灰字寫「最近一次」；
// 虧損算不出發放率寫無法計算、灰字照寫年度；沒配過、去年沒配是 0；完全沒有那一格是「－」
const missing = cashDividendFacts({
  'liveCashDividendYield.EOD': cell(0),
  'liveDividendPerShare.EOD': cell(0),
  'dividendDistributionCount.TTM': cell(0),
  'consecutiveDividendYears.FY': cell(0, { fiscalYear: 2025 }),
  'dividendPayoutRatio.FY': cell(null, { nullReason: 'zero_or_negative_denominator', fiscalYear: 2025 }),
  'dividendCoverageRatio.5Y_FY': cell(null, { nullReason: 'insufficient_history' }),
  'exDividendFillDays.EOD': cell(null, { nullReason: 'ex_dividend_not_filled' })
}, '7777')
assert.deepEqual(rows(missing).map(([label, value, note]) => [label, value, note]), [
  ['現金殖利率', '0%', null],
  ['近一年現金股利', '0 元', null],
  ['連續配息', '0 年', null],
  ['盈餘發放率', '無法計算', '2025 年度'],
  ['現金流量股利\n保障倍數', '未滿 5 年', null],
  ['股利成長率', '－', null],
  ['填權息天數', '尚未填權息', '最近一次']
])

console.log('check-cash-dividend-card: ok')
