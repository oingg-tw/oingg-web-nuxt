// 均線頁（shared/utils/moving-averages.ts 的 movingAveragePageOf、app/utils/moving-averages-text.ts）：近一年留每一天、更早每週一點，
// 答句的高於／低於、排列、連續月數與週 DIF。Run: node scripts/check-moving-averages.mjs
import assert from 'node:assert/strict'
import * as pages from '../shared/utils/moving-averages.ts'
import * as format from '../shared/utils/number-format.ts'

Object.assign(globalThis, pages, format)
const { aboveMa60Answer, alignmentAnswer, movingAverageAnswer, movingAverageRows, weeklyDifAnswer } = await import('../app/utils/moving-averages-text.ts')

// 三年的平日，收盤一路漲 1 元；最後一天是 2026-12-22（週二）
const dates = []
for (let day = Date.UTC(2023, 11, 22); day <= Date.UTC(2026, 11, 22); day += 86_400_000) if (![0, 6].includes(new Date(day).getUTCDay())) dates.push(new Date(day).toISOString().slice(0, 10))
const close = dates.map((_, index) => 100 + index)
const average = size => close.map((_, index) => (index + 1 < size ? null : close.slice(index + 1 - size, index + 1).reduce((a, b) => a + b, 0) / size))
const history = {
  symbol: '2330', tradeDate: '2026-12-22',
  current: { maAlignment: 1, maAlignmentSince: '2024-06-06', closeAboveMa60Months: 12, ma5: 881.5, bias5d: 0.34, bias20d: 1.09, bias60d: 3.46, bias120d: 7.23 },
  daily: { dates, adjustedClose: close, ma20: average(20), ma60: average(60), ma120: average(120) },
  weeklyDif: { dates: ['2026-12-11', '2026-12-18', '2026-12-25'], dif: [null, 12.3456, null] },
  ma60Checkpoints: { dates: Array.from({ length: 14 }, (_, index) => `2025-${String(index + 1).padStart(2, '0')}-10`), above: [null, ...Array(13).fill(true)] }
}
const page = pages.movingAveragePageOf(history)
assert.equal(page.days.dates[0], '2025-12-22')
assert.equal(page.days.dates.at(-1), '2026-12-22')
assert.equal(page.days.close.length, page.days.dates.length)
// 每週一點：除了最後一天，每一點都是那一週的最後一個交易日（週五）
assert.ok(page.weeks.dates.slice(0, -1).every(date => new Date(`${date}T00:00Z`).getUTCDay() === 5))
assert.equal(page.weeks.dates.at(-1), '2026-12-22')
assert.equal(page.checks.length, 12)
assert.deepEqual(page.dif, { date: '2026-12-18', value: 12.3456 })
assert.equal(pages.movingAveragePageOf({ ...history, daily: { dates: [], adjustedClose: [], ma20: [], ma60: [], ma120: [] } }), null)

assert.equal(movingAverageAnswer('台積電', page), `台積電 2026-12-22 收盤 ${close.at(-1)}.00 元，高於 20、60、120 日均線。`)
assert.deepEqual(movingAverageRows(page).map(row => row.alias), ['週線', '月線', '季線', '半年線'])
assert.deepEqual(movingAverageRows(page).map(row => row.gapPct), [0.34, 1.09, 3.46, 7.23])
assert.equal(movingAverageRows(page)[0].value, 881.5)
const mixed = { ...page, current: { ...page.current, bias5d: 0.5, bias20d: -0.19, bias60d: 2.14, bias120d: null }, days: { dates: ['2026-12-22'], close: [2145], ma20: [2149], ma60: [2100], ma120: [null] } }
assert.equal(movingAverageAnswer('台積電', mixed), '台積電 2026-12-22 收盤 2,145 元，高於 60 日均線，低於 20 日均線。')
assert.equal(movingAverageAnswer('新股', { ...page, current: { ...page.current, bias20d: null, bias60d: null, bias120d: null }, days: { dates: ['2026-12-22'], close: [50], ma20: [null], ma60: [null], ma120: [null] } }), '新股 2026-12-22 收盤 50.00 元。上市未滿 20 個交易日，還沒有 20 日以上的均線。')
assert.equal(alignmentAnswer('台積電', { maAlignment: -1, maAlignmentSince: '2026-12-22' }), '台積電是空頭排列，從 2026-12-22 開始。收盤價、20 日、60 日、120 日均線由低到高排。')
assert.equal(alignmentAnswer('台積電', { maAlignment: 0, maAlignmentSince: null }), '台積電未形成排列。收盤價、20 日、60 日、120 日均線沒有照順序排。')
assert.equal(alignmentAnswer('台積電', { maAlignment: null, maAlignmentSince: null }), null)
assert.equal(aboveMa60Answer(page), '12 個月以上，最近一次是 2025-14-10。每個月看 10 日以後第一個交易日。')
assert.equal(aboveMa60Answer({ ...page, current: { closeAboveMa60Months: 0 }, checks: [{ date: '2026-12-22', above: false }] }), '0 個月，最近一次（2026-12-22）收盤價在 60 日均線之下。每個月看 10 日以後第一個交易日。')
assert.equal(weeklyDifAnswer({ date: '2026-12-18', value: -12.345 }), '負的，截至 2026-12-18 那一週是 −12.35 元。')
assert.equal(weeklyDifAnswer(null), null)
console.log('PASS: moving averages')
