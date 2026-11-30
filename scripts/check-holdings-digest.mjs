// app/utils/holdings-digest.ts：今日摘要把業務中台 GET /holdings/digest 的每一塊寫成畫面的字（2026-11-30）。
// Run: node scripts/check-holdings-digest.mjs
import assert from 'node:assert/strict'
import { groupThousands } from '../shared/utils/number-format.ts'
import { withExType } from '../shared/utils/business-shapes.ts'
import { EX_TYPE_LABELS, monthDay, shortDayLabel } from '../app/utils/dividend-event.ts'
import { RIVER_ZONE_NAMES } from '../app/utils/river-zone.ts'
import { periodText, priceText, ratioText } from '../app/utils/capital-increases.ts'
import { closeDateNote, exDateRows, groupBySymbol, monthRows, nextDayWords, paidTodayRows, paymentRows, riverRows } from '../app/utils/holdings-digest.ts'

// 網站裡是自動匯入的
Object.assign(globalThis, { groupThousands, withExType, EX_TYPE_LABELS, monthDay, shortDayLabel, RIVER_ZONE_NAMES, periodText, priceText, ratioText })

const dividend = fields => ({ symbol: '2330', exDividendDate: null, exRightsDate: null, paymentDate: null, stockDividendDistributionDate: null, payoutStatus: 'announced', cashDividend: null, stockDividendRatio: null, sharesHeld: 3000, sharesHeldIsEstimate: true, cashAmount: null, stockShares: null, fractionalShares: null, ...fields })
const today = '2026-12-10'

// 今天入帳：現金與配股各一列，ETF 寫收益分配；別天入帳的不列
assert.deepEqual(paidTodayRows([
  dividend({ symbol: '00878', paymentDate: today, cashAmount: 1540.4, payoutStatus: 'paid' }),
  dividend({ symbol: '1101', paymentDate: today, cashAmount: 3100, stockDividendDistributionDate: today, stockShares: 120 }),
  dividend({ symbol: '2412', paymentDate: '2026-12-26', cashAmount: 3600 })
], today).map(row => [row.symbol, row.label, row.text]), [
  ['00878', '入帳', '收益分配 1,540 元今天入帳'],
  ['1101', '入帳', '現金股利 3,100 元今天入帳'],
  ['1101', '入帳', '配股 120 股今天入帳']
])

// 下一個交易日除權息：除息、除權、權息各自的寫法；入帳日沒公布要說；除息與除權不同天的只留那一天的那一半
const next = '2026-12-11'
assert.deepEqual(exDateRows([
  dividend({ symbol: '2412', exDividendDate: next, cashDividend: 1.2, cashAmount: 3600, paymentDate: '2026-12-26' }),
  dividend({ symbol: '1216', exDividendDate: next, cashDividend: 2.70000137, cashAmount: 8100 }),
  dividend({ symbol: '2002', exRightsDate: next, stockDividendRatio: 0.05, stockShares: 150 }),
  dividend({ symbol: '2881', exDividendDate: next, exRightsDate: next, cashDividend: 1, cashAmount: 3000, stockDividendRatio: 0.03, stockShares: 90, paymentDate: '2027-01-05' }),
  dividend({ symbol: '2603', exDividendDate: '2026-12-18', exRightsDate: next, cashDividend: 5, cashAmount: 15000, stockDividendRatio: 0.1, stockShares: 300 })
], next).map(row => [row.symbol, row.label, row.text]), [
  ['1216', '除息', '每股 2.7 元，你有 3,000 股，預估 8,100 元，入帳日還沒公布'],
  ['2002', '除權', '每股配 0.05 股，你有 3,000 股，預估 150 股'],
  ['2412', '除息', '每股 1.2 元，你有 3,000 股，預估 3,600 元，12/26 入帳'],
  ['2603', '除權', '每股配 0.1 股，你有 3,000 股，預估 300 股'],
  ['2881', '除權息', '每股 1 元、配 0.03 股，你有 3,000 股，預估 3,000 元、90 股，1/5 入帳']
])
assert.equal(exDateRows([dividend({ exDividendDate: next })], next)[0].text, '每股金額還沒公布，你有 3,000 股，入帳日還沒公布', '金額還沒公布')

// 增資繳款：期間、每仟股、認購價；還沒定價要說
assert.deepEqual(paymentRows([
  { symbol: '6488', companyName: '環球晶', exRightsDate: '2026-11-20', subscriptionPaymentStartDate: '2026-12-01', subscriptionPaymentEndDate: '2026-12-11', stockHoldingRatio: 85.45708866, subscriptionPricePerShare: 120, paymentPhase: 'in_progress', paymentPeriodNullReason: null },
  { symbol: '3008', companyName: null, exRightsDate: null, subscriptionPaymentStartDate: null, subscriptionPaymentEndDate: null, stockHoldingRatio: null, subscriptionPricePerShare: null, paymentPhase: 'unknown', paymentPeriodNullReason: 'not_announced' }
]).map(row => [row.symbol, row.text, row.to]), [
  ['3008', '繳款 還沒公告，還沒定價', '/calendar/capital-increases#ci-3008'],
  ['6488', '繳款 12/1～12/11，每仟股可認購 85.4571 股，認購價 120 元', '/calendar/capital-increases#ci-6488']
])

// 河道位置：照觀察清單的順序，0 破底、1 底層；不認得的位置不列
const bands = [
  { symbol: '2454', peRatioRiverBand: 1, knowledgeDate: '2026-12-09' },
  { symbol: '2303', peRatioRiverBand: 0, knowledgeDate: '2026-12-10' },
  { symbol: '9999', peRatioRiverBand: 9, knowledgeDate: null }
]
assert.deepEqual(riverRows(bands).map(row => [row.symbol, row.text, row.to]), [
  ['2454', '在近 5 年河流圖的底層', '/stock/2454/pe-ratio'],
  ['2303', '在近 5 年河流圖的破底', '/stock/2303/pe-ratio']
])
assert.equal(closeDateNote(bands), '收盤資料 12/10', '寫最新的那一天')
assert.equal(closeDateNote([]), null)

// 同一檔的列排在一起，照第一次出現的順序
assert.deepEqual(groupBySymbol([
  { symbol: '2330', label: '入帳', text: 'a', to: '/' },
  { symbol: '2412', label: '除息', text: 'b', to: '/' },
  { symbol: '2330', label: '增資繳款', text: 'c', to: '/' }
]).map(group => [group.symbol, group.rows.map(row => row.text)]), [['2330', ['a', 'c']], ['2412', ['b']]])

// 這個月入帳：今天的寫「今天」，金額沒有寫「－」，合計只加有的
const month = monthRows([
  dividend({ symbol: '00878', exDividendDate: '2026-11-18', paymentDate: today, cashAmount: 1540 }),
  dividend({ symbol: '2412', exDividendDate: next, paymentDate: '2026-12-26', cashAmount: 3600 }),
  dividend({ symbol: '2881', exDividendDate: '2026-12-04', paymentDate: '2026-12-30', cashAmount: null })
], today)
assert.deepEqual(month.rows.map(row => [row.symbol, row.exText, row.payText, row.amountText]), [['00878', '11/18', '今天', '1,540'], ['2412', '12/11', '12/26', '3,600'], ['2881', '12/4', '12/30', '－']])
assert.equal(month.total, '5,140')
assert.equal(month.monthText, '12 月')

// 「明天」：日曆上的明天直接寫；週五、連假前寫出下一個交易日是哪天；不知道就不寫日期
assert.deepEqual(nextDayWords(today, next), { title: '明天（12/11）有什麼？', lead: '明天' })
assert.deepEqual(nextDayWords('2026-12-11', '2026-12-14'), { title: '下一個交易日（12/14 週一）有什麼？', lead: '12/14' })
assert.deepEqual(nextDayWords(today, null), { title: '下一個交易日有什麼？', lead: '下一個交易日' })

console.log('PASS: holdings digest text')
