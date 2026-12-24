// 潰瘍指數個股頁（app/utils/ulcer-index.ts）：網址的期別、答句、每個月底歷史的空值原因、回落曲線的最大回落那一段、篩選欄位連過去帶期別。
// 數字是 DEV 的真資料（台積電，2026-12-05 讀 ulcer-breakdown，資料日期 2026-12-04）；歷史與回落只取頭尾幾點。
// Run: node scripts/check-ulcer-index.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { minusSign } from '../shared/utils/number-format.ts'
import { nullReasonShortText, nullValueAnswer } from '../app/utils/metric-null-reason.ts'
import { trimEmptyEnds } from '../app/utils/metric-history-points.ts'
import { stockMetricPath } from '../shared/utils/metric-pages.ts'

Object.assign(globalThis, { minusSign, nullReasonShortText, nullValueAnswer, trimEmptyEnds })
const { ulcerAnswer, ulcerDrawdownEntries, ulcerDrawdownPeriods, ulcerHistoryAnswer, ulcerHistoryEntries, ulcerLatestDrawdown, ulcerYearsOf } = await import('../app/utils/ulcer-index.ts')

// 網址的 ?years= 是讀者改得到的值：只認 1／3／5／10
assert.equal(ulcerYearsOf('3'), 3)
assert.equal(ulcerYearsOf(['10']), 10)
assert.equal(ulcerYearsOf('2'), 1)
assert.equal(ulcerYearsOf(undefined), 1)
assert.equal(ulcerYearsOf('abc'), 1)

const current = {
  tradeDate: '2026-12-04', ulcerIndex: 6.24, ulcerIndexNullReason: null, ulcerPerformanceIndex: null, ulcerPerformanceIndexNullReason: null,
  annualizedReturnPct: 56.93, averageRiskFreeRatePct: 2, maxDrawdownPct: -22.63, peakDate: '2026-10-06', troughDate: '2026-11-20'
}
const tsmc = {
  symbol: '2330', lookbackYears: 1, current,
  drawdown: { dates: ['2025-12-08', '2026-10-06', '2026-11-20', '2026-12-04'], drawdownPct: [0, 0, -22.63, -12.57] },
  history: { months: ['2015-12', '2016-01', '2016-02', '2026-12'], ulcerIndex: [null, 3.6, null, 6.24], ulcerPerformanceIndex: [null, 0.12, null, 8.8], nullReasons: [null, null, 'no_trade', null] }
}

// 「回落有多深」的答句（2026-12-08）：最深一次跌多少與哪兩天、最新一天離高點多少；潰瘍指數與潰瘍表現指數不在這一句（各有自己那一段）
assert.equal(ulcerAnswer('台積電', 1, tsmc, '2026-12-04'), '近 1 年最深一次跌 22.63%（10/6 高點到 11/20），12/4 收盤離高點 12.57%。')
assert.equal(ulcerAnswer('台積電', 1, { ...tsmc, current: { ...current, ulcerPerformanceIndex: 8.8 } }, '2026-12-04'), '近 1 年最深一次跌 22.63%（10/6 高點到 11/20），12/4 收盤離高點 12.57%。')
// 最新一天回到高點
assert.equal(ulcerAnswer('台積電', 1, { ...tsmc, drawdown: { ...tsmc.drawdown, drawdownPct: [0, 0, -22.63, 0] } }, '2026-12-04'), '近 1 年最深一次跌 22.63%（10/6 高點到 11/20），12/4 收盤在高點。')
// 近 3 年的高點與谷底在去年：寫年份
assert.equal(ulcerAnswer('台積電', 3, { ...tsmc, current: { ...current, ulcerIndex: 7.62, maxDrawdownPct: -30.51, peakDate: '2025-01-22', troughDate: '2025-04-09' } }, '2026-12-04'), '近 3 年最深一次跌 30.51%（2025/1/22 高點到 2025/4/9），12/4 收盤離高點 12.57%。')
// 一路上漲沒有回落
assert.equal(ulcerAnswer('台積電', 1, { ...tsmc, current: { ...current, ulcerIndex: 0, maxDrawdownPct: 0, peakDate: null, troughDate: null } }, '2026-12-04'), '近 1 年台積電沒有從高點回落過。')
// 算不出來說原因，不寫「沒有」；沒有收盤價（404）才是沒有
assert.equal(ulcerAnswer('新上市', 3, { ...tsmc, current: { ...current, ulcerIndex: null, ulcerIndexNullReason: 'insufficient_history' } }, '2026-12-04'), '新上市 近 3 年的潰瘍指數無法計算：可比較的歷史資料深度不足。')
// 已經下市的公司最新一天是好幾年前，也要寫年份（日月光，2026-12-24）
assert.equal(ulcerAnswer('日月光', 1, { ...tsmc, current: { ...current, tradeDate: '2018-04-17', maxDrawdownPct: -10.54, peakDate: '2017-11-27', troughDate: '2017-12-27' } }, '2026-12-24'), '近 1 年最深一次跌 10.54%（2017/11/27 高點到 2017/12/27），2018/4/17 收盤離高點 12.57%。')
assert.equal(ulcerAnswer('優你康', 1, { ...tsmc, current: { ...current, tradeDate: '2026-09-02', maxDrawdownPct: -89.22, peakDate: '2025-09-10', troughDate: '2026-08-25' } }, '2026-12-24'), '近 1 年最深一次跌 89.22%（2025/9/10 高點到 2026/8/25），9/2 收盤離高點 12.57%。')
assert.equal(ulcerAnswer('台積電', 1, null, '2026-12-04'), '目前沒有台積電的潰瘍指數。')

// 回落曲線：每天一點，最大回落那一段是灰底；最新一天離高點多少
assert.equal(ulcerDrawdownEntries(tsmc).length, 4)
assert.deepEqual(ulcerDrawdownPeriods(tsmc), [{ from: '2026-10-06', to: '2026-11-20', label: '最大回落' }])
assert.deepEqual(ulcerDrawdownPeriods({ ...tsmc, current: { ...current, maxDrawdownPct: 0 } }), [])
assert.equal(ulcerLatestDrawdown(tsmc), -12.57)

// 每個月底的歷史：頭尾沒有值的月份不畫，中間的留空白；潰瘍指數有值、潰瘍表現指數是 null 時原因屬於後者
const ui = ulcerHistoryEntries(tsmc, 'ulcerIndex')
assert.deepEqual(ui.map(entry => entry.label), ['2016-01', '2016-02', '2026-12'])
assert.equal(ui[1].values.ulcerIndex.nullReason, 'no_trade')
const upiOnly = { ...tsmc, history: { ...tsmc.history, ulcerIndex: [null, 3.6, 0, 6.24], ulcerPerformanceIndex: [null, 0.12, null, 8.8], nullReasons: [null, null, 'zero_or_negative_denominator', null] } }
assert.equal(ulcerHistoryEntries(upiOnly, 'ulcerPerformanceIndex')[1].values.ulcerPerformanceIndex.nullReason, 'zero_or_negative_denominator')
assert.equal(ulcerHistoryEntries(upiOnly, 'ulcerIndex')[1].values.ulcerIndex.nullReason, null)
assert.equal(ulcerHistoryAnswer(1, ui, 'ulcerIndex'), '每個月底的近 1 年潰瘍指數，2016 年以來最高 6.24%（2026 年 12 月），最近一個月底 6.24%。')
assert.equal(ulcerHistoryAnswer(1, ulcerHistoryEntries(tsmc, 'ulcerPerformanceIndex'), 'ulcerPerformanceIndex'), '每個月底的近 1 年潰瘍表現指數，2016 年以來最高 8.80（2026 年 12 月），最近一個月底 8.80。')

// 篩選結果的潰瘍指數欄位連到這一頁，帶著期別；近 1 年是預設不帶
assert.equal(stockMetricPath('2330', 'ulcerIndex.3Y_1D'), '/stock/2330/ulcer-index?years=3')
assert.equal(stockMetricPath('2330', 'ulcerPerformanceIndex.10Y_1D'), '/stock/2330/ulcer-index?years=10')
assert.equal(stockMetricPath('2330', 'ulcerIndex.1Y_1D'), '/stock/2330/ulcer-index')
assert.equal(stockMetricPath('2330', 'roe.TTM'), '/stock/2330/roe')

console.log('PASS: ulcer index')
