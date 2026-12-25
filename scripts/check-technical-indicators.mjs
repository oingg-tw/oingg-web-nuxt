// 技術指標頁（shared/utils/technical-indicators.ts 的 technicalPageOf、app/utils/technical-indicators-text.ts）：近一年留每一天、更早每週一點，
// 日、週 KD 不混在一起，掛牌不夠久寫還差什麼，答句只有日期與數字。Run: node scripts/check-technical-indicators.mjs
import assert from 'node:assert/strict'
import * as format from '../shared/utils/number-format.ts'
import { technicalPageOf, volumeSeriesOf } from '../shared/utils/technical-indicators.ts'
import { holdingsMonthsBefore } from '../app/utils/holdings-format.ts'

Object.assign(globalThis, format, { holdingsMonthsBefore })
const { kdAnswer, macdAnswer, mfiAnswer, obvAnswer, obvSinceStart, rsiAnswer, technicalHead } = await import('../app/utils/technical-indicators-text.ts')

// 兩年的平日；每一天的每一欄放同一個序號，切錯位置就對不上
const dates = []
for (let day = Date.UTC(2024, 11, 25); day <= Date.UTC(2026, 11, 24); day += 86_400_000) if (![0, 6].includes(new Date(day).getUTCDay())) dates.push(new Date(day).toISOString().slice(0, 10))
const numbers = dates.map((_, index) => index)
const daily = { dates, adjustedClose: numbers, kdK: numbers, kdD: numbers, rsi14: numbers, macdDif: numbers, macdDifEma9: numbers, macdHistogram: numbers, mfi14: numbers, obv: numbers }
const weekly = { dates: ['2026-12-18', '2026-12-24'], adjustedClose: [1, 2], kdK: [10, 61.5], kdD: [20, 58.25] }
const page = technicalPageOf({ symbol: '2330', tradeDate: '2026-12-24', daily, weekly })
assert.equal(page.days.dates[0], '2025-12-24')
assert.equal(page.days.dates.length, page.days.macdHistogram.length)
assert.ok(page.weeks.dates.slice(0, -1).every(date => new Date(`${date}T00:00Z`).getUTCDay() === 5))
assert.ok(page.weeks.dates.every((date, index) => dates[page.weeks.rsi14[index]] === date))
assert.equal(page.weekly, weekly)
assert.equal(technicalPageOf({ symbol: '1', tradeDate: '', daily: { ...daily, dates: [] }, weekly }), null)

const last = { ...page, days: { ...page.days, kdK: [45.123], kdD: [50], rsi14: [48.7], macdDif: [-12.345], macdDifEma9: [1234.5], macdHistogram: [-3] } }
assert.equal(kdAnswer('台積電', last), '台積電 2026-12-24 的日 KD 是 K 值 45.12、D 值 50.00，週 KD 是 K 值 61.50、D 值 58.25。')
assert.equal(rsiAnswer('台積電', last), '台積電 2026-12-24 的 14 日 RSI 是 48.70。')
assert.equal(macdAnswer('台積電', last), '台積電 2026-12-24 的 DIF 是 −12.35 元，它的 9 日平均是 1,234.50 元，柱狀體是 −3.00 元。')
const fresh = { ...last, days: { ...last.days, kdK: [null], rsi14: [null], macdDif: [null] }, weekly: { ...weekly, kdK: [null] } }
assert.equal(kdAnswer('新股', { ...last, weekly: fresh.weekly }), '新股 2026-12-24 的日 KD 是 K 值 45.12、D 值 50.00，週線不滿 9 週，算不出週 KD。')
assert.equal(kdAnswer('新股', fresh), '新股的股價資料不滿 9 個交易日，算不出 KD。')
assert.equal(rsiAnswer('新股', fresh), '新股的股價資料不滿 15 個交易日，算不出 RSI。')
assert.equal(macdAnswer('新股', fresh), '新股的股價資料不滿 26 個交易日，算不出 MACD。')
assert.equal(macdAnswer('新股', { ...last, days: { ...last.days, macdDifEma9: [null] } }), '新股 2026-12-24 的 DIF 是 −12.35 元；股價資料不滿 34 個交易日，算不出 9 日平均。')
// MFI 取最後一個有值的那天（成交量比收盤價晚到）；OBV 從畫出來的第一天起算、股換成張，十萬張以上用萬張
assert.equal(mfiAnswer('台積電', { ...last, days: { ...last.days, dates: ['2026-12-23', '2026-12-24'], mfi14: [41.64, null] } }), '台積電 2026-12-23 的 14 日 MFI 是 41.64。')
assert.deepEqual(obvSinceStart([null, 5000, 8000, 1000, null]), { data: [null, 0, 3, -4, null], unit: '張' })
assert.deepEqual(obvSinceStart([0, 250_000_000]), { data: [0, 25], unit: '萬張' })
const obvPage = obv => ({ ...page, days: { ...page.days, dates: ['2026-09-20', '2026-10-01', '2026-12-24'], obv } })
assert.equal(obvAnswer('台積電', obvPage([9e9, 5000, 1000])), '台積電近三個月的 OBV 減少 4 張，上漲日的成交量比下跌日少。')
assert.equal(obvAnswer('台積電', obvPage([0, 5000, 5000])), '台積電近三個月的 OBV 沒有增減。')

// 指標速覽卡片標題後面的數字；還算不出來的留空
assert.deepEqual(['kd', 'rsi', 'macd', 'mfi'].map(indicator => technicalHead(indicator, { ...last, days: { ...last.days, mfi14: [41.64, null] } })), ['K 值 45.12、D 值 50.00', '48.70', 'DIF −12.35 元', '41.64'])
assert.deepEqual([technicalHead('obv', obvPage([9e9, 5000, 1000])), technicalHead('obv', obvPage([0, 5000, 5000])), technicalHead('rsi', fresh), technicalHead('kd', null)], ['近三個月 −4 張', '', '', ''])

// 成交量頁：股換成張、每月日均不算還沒公布的那天、柱子照收盤比前一天（前一個月底）
const series = volumeSeriesOf({ daily: { dates: ['2026-11-30', '2026-12-23', '2026-12-24'], adjustedClose: [10, 9, 9.5], volume: [2_000_000, 1_234_567, null], volumeMa5: [null, null, null], volumeMa20: [null, null, null], turnoverRate: [1, 2, null] } })
assert.deepEqual(series.days.map(day => [day.volume, day.change]), [[2000, 0], [1234.6, -1], [null, 1]])
assert.deepEqual(series.months, [{ month: '2026-11', close: 10, averageDailyLots: 2000, change: 0 }, { month: '2026-12', close: 9.5, averageDailyLots: 1234.6, change: -1 }])
console.log('PASS: technical indicators')
