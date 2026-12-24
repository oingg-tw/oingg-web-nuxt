// 個股輪廓組成指標的逐月歷史（app/utils/factor-history.ts）：查詢參數、照日期排（不靠回傳順序）、頭尾空月不畫、答句的正負零與空值、
// 篩選格子連過去帶到那一段。數字是 DEV 的真資料（2026-12-22 讀 metric-history：台積電 2026-11 標準化未預期營收 1.35、近三個月營收年增率
// 變化 4.91，2026-12-21 距 52 週高點 −15.09；國泰金 2026-11 的變化 −52.75，中間兩個月 low_base）。
// Run: node scripts/check-factor-history.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { formatSignificantDigits, minusSign } from '../shared/utils/number-format.ts'
import { nullReasonShortText, nullValueAnswer } from '../app/utils/metric-null-reason.ts'
import { trimEmptyEnds } from '../app/utils/metric-history-points.ts'
import { stockMetricPath } from '../shared/utils/metric-pages.ts'

Object.assign(globalThis, { metricCellText, formatSignificantDigits, minusSign, nullReasonShortText, nullValueAnswer, trimEmptyEnds })
import { metricCellText } from '../app/utils/metric-history-points.ts'
const { distanceHistoryAnswer, factorAnswer, factorHistoryEntries, factorHistoryQuery, factorLatest } = await import('../app/utils/factor-history.ts')

// 查詢：月營收兩支是月資料，距 52 週高點每天一筆、取月底；都是 132 期（server/api/cached 的白名單只收這個）
assert.deepEqual(factorHistoryQuery('sus'), { metricCode: 'sus', timeframe: 'M', limit: '132' })
assert.deepEqual(factorHistoryQuery('distanceFrom52wHigh'), { metricCode: 'distanceFrom52wHigh', timeframe: '1Y_1D', sampling: 'monthEnd', limit: '132' })

// 月底取樣曾經新的在前：照日期排，最新一點是最近一個交易日；標籤寫月份
const priceDays = { entries: [
  { tradeDate: '2026-12-21', value: -15.09, nullReason: null },
  { tradeDate: '2026-11-30', value: -8.2, nullReason: null },
  { tradeDate: '2016-01-30', value: -8.09, nullReason: null }
] }
assert.deepEqual(factorHistoryEntries(priceDays, 'distanceFrom52wHigh').map(entry => entry.label), ['2016-01', '2026-11', '2026-12'])
assert.equal(factorLatest(priceDays).date, '2026-12-21')
assert.equal(factorAnswer('台積電', 'distanceFrom52wHigh', factorLatest(priceDays)), '台積電 2026-12-21 的收盤，比過去 52 週的最高收盤低 15.09%。')
assert.equal(factorAnswer('台積電', 'distanceFrom52wHigh', { date: '2026-12-21', value: 0, nullReason: null }), '台積電 2026-12-21 的收盤，就是過去 52 週的最高收盤。')

// 這幾年：離最遠的月份；收在新高的只數月底，最後一點是最近一個交易日不算
const history = factorHistoryEntries({ entries: [
  { tradeDate: '2016-01-30', value: 0, nullReason: null },
  { tradeDate: '2022-10-31', value: -45.21, nullReason: null },
  { tradeDate: '2026-11-30', value: 0, nullReason: null },
  { tradeDate: '2026-12-21', value: 0, nullReason: null }
] }, 'distanceFrom52wHigh')
assert.equal(distanceHistoryAnswer(history), '2016 年以來，離 52 週高點最遠的是 2022 年 10 月的 \u221245.21%；有 2 個月底收在 52 週最高收盤。')
assert.equal(distanceHistoryAnswer(history.slice(0, 1)), '')

// 頭尾沒有值的月份不畫（還沒掛牌、歷史不夠），中間的留空白
const months = { entries: [
  { yearMonth: '2015-12', value: null, nullReason: 'insufficient_history' },
  { yearMonth: '2016-01', value: 3.1, nullReason: null },
  { yearMonth: '2016-02', value: null, nullReason: 'low_base' },
  { yearMonth: '2016-03', value: -52.75, nullReason: null }
] }
const trimmed = factorHistoryEntries(months, 'revenueYoy3mChange3m')
assert.deepEqual(trimmed.map(entry => entry.label), ['2016-01', '2016-02', '2016-03'])
assert.equal(trimmed[1].values.revenueYoy3mChange3m.nullReason, 'low_base')

// 答句：正負寫高低、數字取絕對值，零另外一句；空值寫原因
assert.equal(factorAnswer('台積電', 'revenueYoy3mChange3m', { date: '2026-11', value: 4.91, nullReason: null }), '台積電截至 2026-11 的近三個月累計營收年增率，比 3 個月前高 4.91 個百分點。')
assert.equal(factorAnswer('國泰金', 'revenueYoy3mChange3m', { date: '2026-11', value: -52.75, nullReason: null }), '國泰金截至 2026-11 的近三個月累計營收年增率，比 3 個月前低 52.75 個百分點。')
assert.equal(factorAnswer('台積電', 'revenueYoy3mChange3m', { date: '2026-11', value: 0, nullReason: null }), '台積電截至 2026-11 的近三個月累計營收年增率，跟 3 個月前一樣。')
assert.equal(factorAnswer('台積電', 'sus', { date: '2026-11', value: 1.35, nullReason: null }), '台積電 2026-11 的營收，比用自己過去規律推估的高 1.35 個標準差（標準化未預期營收）。')
assert.equal(factorAnswer('國泰金', 'sus', { date: '2026-11', value: -0.76, nullReason: null }), '國泰金 2026-11 的營收，比用自己過去規律推估的低 0.76 個標準差（標準化未預期營收）。')
const nullAnswer = factorAnswer('國泰金', 'revenueYoy3mChange3m', { date: '2026-11', value: null, nullReason: 'low_base' })
assert.match(nullAnswer, /^國泰金 2026-11 的近三個月營收年增率變化.+：用來比較的基準太小/)
assert.equal(factorAnswer('台積電', 'sus', null), '')
assert.equal(factorAnswer('台積電', 'revenueYoy3m', { date: '2026-11', value: 59.36, nullReason: null }), '台積電截至 2026-11 的近三個月營收合計，比去年同樣三個月多 59.36%。')
assert.equal(factorAnswer('富邦金', 'revenueYoy3m', { date: '2026-11', value: -66.05, nullReason: null }), '富邦金截至 2026-11 的近三個月營收合計，比去年同樣三個月少 66.05%。')
assert.equal(factorAnswer('台積電', 'priceReturn52w', { date: '2026-12-21', value: 53.5, nullReason: null }), '台積電 2026-12-21 的收盤，比一年前漲 53.5%（只算股價，不含現金股利）。')
assert.equal(factorAnswer('台積電', 'priceReturn52w', { date: '2022-10-31', value: -33.9, nullReason: null }), '台積電 2022-10-31 的收盤，比一年前跌 33.9%（只算股價，不含現金股利）。')
for (const text of [nullAnswer]) assert.ok(!/[強弱好差]/.test(text), text)

// 篩選格子：月營收三支連到月營收年增率頁那一段，股價兩支連到距 52 週高點那一頁
assert.equal(stockMetricPath('2330', 'sus.M'), '/stock/2330/monthly-revenue-growth#stock-revenue-surprise')
assert.equal(stockMetricPath('2330', 'revenueYoy3mChange3m.M'), '/stock/2330/monthly-revenue-growth#stock-revenue-acceleration')
assert.equal(stockMetricPath('2330', 'distanceFrom52wHigh.1Y_1D'), '/stock/2330/52-week-high')
assert.equal(stockMetricPath('2881', 'revenueYoy3m.M'), '/stock/2881/monthly-revenue-growth#stock-revenue-3m')
assert.equal(stockMetricPath('2330', 'priceReturn52w.1Y_1D'), '/stock/2330/52-week-high#stock-52-week-return')
assert.equal(stockMetricPath('2330', 'evToOcfTopFifth6m.EOD'), '/stock/2330/ev-to-ocf')
assert.equal(stockMetricPath('2330', 'consecutiveRevenueGrowthMonths.M'), '/stock/2330/monthly-revenue-growth#calc-consecutiveRevenueGrowthMonths')

console.log('check-factor-history: PASS')
