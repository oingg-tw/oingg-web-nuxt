// ETF 價格走勢（shared/utils/etf-price.ts）：沒成交的日子不算、沒配過息只有一條線、每年的年底最高最低、答句的近一年。node scripts/check-etf-price.mjs
import assert from 'node:assert/strict'
import { groupThousands } from '../shared/utils/number-format.ts'
import { etfPriceAnswer, etfPriceFrom, etfPricePageOf } from '../shared/utils/etf-price.ts'
globalThis.groupThousands = groupThousands

const day = (tradeDate, splitAdjustedClose, adjustedClose = splitAdjustedClose) => ({ tradeDate, splitAdjustedClose, adjustedClose })
const rows = [day('2025-12-30', 20, 19), day('2026-12-31', 28.35), day('2026-01-02', 21, 20), day('2026-10-28', 35.65, 34.2), day('2026-10-29', null, null), day('2026-10-30', 0, 0)]
const page = etfPricePageOf(rows)
assert.equal(page.tradeDate, '2026-12-31')
assert.deepEqual(page.weeks, { dates: ['2026-01-02', '2026-10-28', '2026-12-31'], close: [21, 35.65, 28.35], total: [20, 34.2, 28.35] }, '同一週留最後一天')
assert.deepEqual(page.years, [{ year: 2026, lastDate: '2026-12-31', close: 28.35, high: 35.65, low: 21 }, { year: 2025, lastDate: '2025-12-30', close: 20, high: 20, low: 20 }])
assert.equal(etfPriceAnswer(page), '2026-12-31 收盤 28.35 元；近一年收盤最高 35.65 元（2026-10-28）、最低 21.00 元（2026-01-02）。')
// 上市未滿一年寫從哪一天起；沒配過息的只有一條線
const young = etfPricePageOf([day('2026-07-20', 10), day('2026-12-31', 1234.5)])
assert.equal(young.weeks.total, null)
assert.equal(etfPriceAnswer(young), '2026-12-31 收盤 1,234.50 元；2026-07-20 以來收盤最高 1,234.50 元（2026-12-31）、最低 10.00 元（2026-07-20）。')
assert.equal(etfPricePageOf([day('2026-12-31', null, null)]), null)
assert.equal(etfPriceFrom(new Date('2026-12-31')), '2016-01-01')
console.log('PASS: etf price')
