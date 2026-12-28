// 篩選結果表每一格的連結（shared/utils/metric-pages.ts 的 metricPageSlug，2026-10-30）：別名的目的地都要有頁，
// 專頁的 metricCode 要直接對到自己的 slug。Run: node scripts/check-metric-page-links.mjs
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { MERGED_METRIC_SLUGS, METRIC_PAGES, METRIC_PAGE_ALIASES, autoMetricPath, autoMetricSlug, autoMetricTimeframe, drawnMetricCode, findAutoMetric, metricPageSlug, moreMetricGroups, moreMetricsOf, pageCalculations, provenanceTimeframe, quickViewChartOf, stockMetricPath } from '../shared/utils/metric-pages.ts'

const registry = new Set(METRIC_PAGES.map(page => page.slug))
for (const [code, slug] of Object.entries(METRIC_PAGE_ALIASES)) {
  // beneish-mscore 是照型錄自動開的頁（findAutoMetric），不在登記表
  assert.ok(registry.has(slug) || slug === autoMetricSlug('beneishMScore') || existsSync(new URL(`../app/pages/stock/[code]/${slug}.vue`, import.meta.url)), `${code} → /${slug} 沒有這一頁`)
}
assert.equal(metricPageSlug('eps'), 'eps')
assert.equal(metricPageSlug('grossMargin'), 'gross-margin')
assert.equal(metricPageSlug('livePeRatio'), 'pe-ratio')
assert.equal(metricPageSlug('liveCashDividendYield'), 'dividend')
assert.equal(metricPageSlug('market'), null)
// 本益比頁畫交易所算法的那支（2026-12-29），普通股本益比、交易所算法的每股盈餘、普通股每股淨值歸到本來那一頁，不自動開頁
assert.deepEqual(['peRatioExchangeBasis', 'peRatio', 'epsExchangeBasis', 'bookValuePerCommonShare'].map(metricPageSlug), ['pe-ratio', 'pe-ratio', 'pe-ratio', 'bvps'])
// 保障倍數的近 3 年、近 5 年併進保障倍數那一頁（2026-12-09）：每個期別的格子都連到那一頁，舊網址轉過去
assert.equal(stockMetricPath('2330', 'dividendCoverageRatio.3Y_FY'), '/stock/2330/dividend-coverage-ratio')
assert.equal(stockMetricPath('2330', 'dividendCoverageRatio.10Y_FY'), '/stock/2330/dividend-coverage-ratio')
for (const [from, to] of Object.entries(MERGED_METRIC_SLUGS)) assert.ok(!METRIC_PAGES.some(page => page.slug === from) && registry.has(to), `${from} 併進 ${to}：舊的不在登記表、新的在`)
assert.equal(metricPageSlug('groupCapitalAdequacyRatio'), 'capital-adequacy')
assert.equal(stockMetricPath('2330', 'exDividendFillDays.EOD'), '/stock/2330/dividend-fill')
assert.equal(stockMetricPath('2330', 'nextDividendEventDate.EOD'), '/stock/2330/dividend')
assert.equal(stockMetricPath('2330', 'latestExDividendDate.EOD'), '/stock/2330/dividend-fill')

// 資本適足率頁畫哪一支（holdingMetricCode，2026-11-22 DEV 實測的三種公司）：金控畫集團資本適足率，銀行照舊，兩支都沒有的照舊（頁面說誰才有）
const cell = (value, nullReason = null) => ({ value, nullReason })
const fhc = [{ values: { bankCarRatio: cell(null, 'not_applicable_industry'), groupCapitalAdequacyRatio: cell(120.11) } }]
const bank = [{ values: { bankCarRatio: cell(13.99), groupCapitalAdequacyRatio: cell(null, 'not_applicable_industry') } }]
assert.equal(drawnMetricCode('bankCarRatio', 'groupCapitalAdequacyRatio', fhc), 'groupCapitalAdequacyRatio')
assert.equal(drawnMetricCode('bankCarRatio', 'groupCapitalAdequacyRatio', bank), 'bankCarRatio')
assert.equal(drawnMetricCode('bankCarRatio', 'groupCapitalAdequacyRatio', []), 'bankCarRatio')
assert.equal(drawnMetricCode('bankCarRatio', undefined, fhc), 'bankCarRatio')
// 指標速覽的卡片也帶著它，圖才會自己判斷
assert.equal(quickViewChartOf('capital-adequacy').holdingMetricCode, 'groupCapitalAdequacyRatio')
// 照型錄自動開的頁（findAutoMetric，2026-12-22）：有計算依據、讀得了歷史、沒登記過的才開；期別先近四季再單季、年度、N 年期
const support = (key, timeframes, provenance = true) => ({ key, timeframes, provenance })
assert.equal(autoMetricSlug('evEbitda'), 'ev-ebitda')
assert.equal(autoMetricTimeframe(support('debtToFcf', ['Q', 'TTM'])), 'TTM')
assert.equal(autoMetricTimeframe(support('revenueCagr', ['3Y_FY', '5Y_FY'])), '3Y_FY')
assert.equal(autoMetricTimeframe(support('grossMarginMedian8q', ['Q'], false)), null)
assert.equal(autoMetricTimeframe(support('beta', ['1Y_1D', '3Y_1W'])), null)
for (const code of ['eps', 'groupCapitalAdequacyRatio']) assert.equal(autoMetricTimeframe(support(code, ['TTM', 'Q'])), null)
assert.deepEqual(findAutoMetric('debt-to-fcf', [support('eps', ['TTM']), support('debtToFcf', ['TTM'])]), { metricCode: 'debtToFcf', timeframe: 'TTM' })
// 期別跟著格子走：5 年那一欄點進去是 5 年的算法；不認得的期別照預設
// 指標總覽每一類最後的「其他指標」（2026-12-25）：型錄分類對到六類、多的分類照小標分組；格子連到別頁的不列；
// 不適用、財報格式沒有、從來沒算過的（值與原因都空）不列，只是這一期算不出來的照列
const catalogMetric = (key, displayName, period = 'Q') => ({ key, name: key, hasProvenance: true, section: displayName ? { displayName } : null, fields: [{ period }] })
const more = moreMetricsOf([
  { key: 'valuation', name: '市場評價', metrics: [catalogMetric('tobinsQ', '淨值類'), catalogMetric('peRatio', '本益比類', 'TTM'), { ...catalogMetric('noProvenance'), hasProvenance: false }] },
  { key: 'resilience', name: '安全韌性', metrics: [catalogMetric('receivablesOverdueRatio', '償債能力'), ...Array.from({ length: 21 }, (_, index) => catalogMetric(`ratio${index}`, index < 20 ? '資產負債結構' : '金融業專用'))] }
])
assert.deepEqual(more[0], { slug: 'tobins-q', name: 'tobinsQ', field: 'tobinsQ.Q', section: 'price', group: '市場評價' })
assert.equal(more.length, 22)
const moreCells = { 'tobinsQ.Q': { value: null, nullReason: 'zero_or_negative_denominator' }, 'ratio0.Q': { value: 1 }, 'ratio1.Q': { value: null, nullReason: 'not_applicable_industry' }, 'ratio20.Q': { value: null, nullReason: null } }
assert.deepEqual(moreMetricGroups(more, moreCells), [{ section: 'price', label: '市場評價', links: [{ slug: 'tobins-q', name: 'tobinsQ' }] }, { section: 'balance', label: '資產負債結構', links: [{ slug: 'ratio0', name: 'ratio0' }] }])
const cagr = support('revenueCagr', ['3Y_FY', '5Y_FY'])
assert.equal(autoMetricPath('2330', cagr, '3Y_FY'), '/stock/2330/revenue-cagr')
assert.equal(autoMetricPath('2330', cagr, '5Y_FY'), '/stock/2330/revenue-cagr?period=5Y_FY')
assert.equal(findAutoMetric('revenue-cagr', [cagr], '5Y_FY').timeframe, '5Y_FY')
assert.equal(findAutoMetric('revenue-cagr', [cagr], '7Y_FY').timeframe, '3Y_FY')
assert.equal(findAutoMetric('no-such-metric', [support('debtToFcf', ['TTM'])]), null)
// 個股頁「數字怎麼算出來的」列哪幾支（2026-12-25）：連到那一頁、型錄說有溯源的；一起算的合成一列，公司申報與交易所公布的不列，N 年前買進的每個年期一列
const calculated = { dailyKdK: ['EOD'], dailyKdD: ['EOD'], rsi14: ['EOD'], macdDif: ['EOD'], livePeRatio: ['EOD'], exchangePeRatio: ['EOD'], peRatioRiverBand: ['1Y_1D', '3Y_1D', '5Y_1D', '10Y_1D'], holdingDividendGrowthRate: ['1Y_EOD', '3Y_EOD'], nonManagerialEmployeeSalaryMean: ['FY'], peRatio: ['TTM'], cyclicalityPercentile: ['EOD'], revenueMaxDrawdown: ['EOD'], profileTotalPercentile: ['EOD'] }
const calculations = (slug, off = []) => pageCalculations(slug, Object.fromEntries(Object.entries(calculated).map(([code, timeframes]) => [code, { timeframes, provenance: !off.includes(code) }]))).map(item => `${item.codes.join('+')}.${item.timeframe}`).join(' ')
assert.equal(calculations('technical-indicators'), 'dailyKdK+dailyKdD.EOD rsi14.EOD')
assert.equal(calculations('technical-indicators', ['rsi14']), 'dailyKdK+dailyKdD.EOD')
assert.equal(calculations('pe-ratio'), 'livePeRatio.EOD peRatioRiverBand.5Y_1D')
// 不能篩選的不列（2026-12-28）：值從篩選的端點讀
assert.deepEqual(pageCalculations('pe-ratio', { epsExchangeBasis: { timeframes: ['TTM'], provenance: true, filterable: false }, riverPeRatio: { timeframes: ['EOD'], provenance: true, filterable: true } }).map(item => item.code), ['riverPeRatio'])
assert.equal(calculations('dividend'), 'holdingDividendGrowthRate.1Y_EOD holdingDividendGrowthRate.3Y_EOD')
assert.equal(calculations('profile'), '')
assert.equal(calculations('cyclicality'), 'revenueMaxDrawdown.EOD')
assert.equal(calculations('six-dimensions'), '')
assert.deepEqual(['EOD', '1Y_1D', 'M', 'TTM', '5Y_FY', '10Y_EOD'].map(provenanceTimeframe), [undefined, undefined, undefined, 'TTM', '5Y_FY', '10Y_EOD'])
assert.equal(stockMetricPath('2330', 'beta.1Y_1D'), '/stock/2330/ulcer-index#calc-beta')
assert.equal(stockMetricPath('2330', 'holdingDividendGrowthRate.5Y_EOD'), '/stock/2330/dividend#calc-holdingDividendGrowthRate-5Y_EOD')
console.log('PASS: metric page links')
