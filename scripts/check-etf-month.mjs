// ETF 月資料（shared/utils/etf-month.ts）：欄位標哪一個月份、集保戶數逐月怎麼排與怎麼跟上個月比。
// Run: node scripts/check-etf-month.mjs
import assert from 'node:assert/strict'
import { etfCustodyMonths, etfFieldMonth } from '../shared/utils/etf-month.ts'

// 集保戶數與月增率用集保自己的月份；上游還沒給時照舊用月報的
assert.equal(etfFieldMonth('custodyAccountCount', { yearMonth: '2026-11', custodyYearMonth: '2026-10' }), '2026-10')
assert.equal(etfFieldMonth('custodyAccountCountMonthlyChangeRate', { yearMonth: '2026-11' }), '2026-11')
assert.equal(etfFieldMonth('aum', { yearMonth: '2026-11', custodyYearMonth: '2026-10' }), '2026-11')

// 0050 的 DEV 實測（2026-08 起才有集保戶數）：新到舊，8 月以前沒數字的不列，第一個月沒有上個月可以比
const monthly = [
  { yearMonth: '2026-07', custodyAccountCount: null }, { yearMonth: '2026-08', custodyAccountCount: 3536644 }, { yearMonth: '2026-09', custodyAccountCount: 3555875 },
  { yearMonth: '2026-10', custodyAccountCount: 3741557 }, { yearMonth: '2026-11', custodyAccountCount: 4120035 }
]
const rows = etfCustodyMonths(monthly, { yearMonth: '2026-11', count: 4120035 })
assert.deepEqual(rows.map(row => row.yearMonth), ['2026-11', '2026-10', '2026-09', '2026-08'])
assert.equal(rows[0].change.toFixed(2), '10.12')
assert.equal(rows[3].change, null)
// 集保比月報早一期：補最新那一列，跟月資料的上個月比
const ahead = etfCustodyMonths(monthly.slice(0, 4), { yearMonth: '2026-11', count: 4120035 })
assert.deepEqual(ahead.map(row => row.yearMonth), ['2026-11', '2026-10', '2026-09', '2026-08'])
assert.equal(ahead[0].change.toFixed(2), '10.12')
// 中間缺月不跟更早的月份比；沒有資料是空的
assert.equal(etfCustodyMonths([{ yearMonth: '2026-12', custodyAccountCount: 110 }, { yearMonth: '2026-10', custodyAccountCount: 100 }], { yearMonth: null, count: null })[0].change, null)
assert.equal(etfCustodyMonths([{ yearMonth: '2027-01', custodyAccountCount: 110 }, { yearMonth: '2026-12', custodyAccountCount: 100 }], { yearMonth: null, count: null })[0].change, 10)
assert.deepEqual(etfCustodyMonths(null, { yearMonth: null, count: null }), [])

console.log('PASS: ETF month')
