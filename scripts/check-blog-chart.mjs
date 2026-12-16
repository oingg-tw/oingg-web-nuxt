// app/utils/blog-chart.ts：部落格文章裡的圖（2026-12-07）。業務中台把 chart 區塊換成 figure.blog-chart、data-chart 是跳脫過的 JSON；
// 資料是本機業務中台（讀 DEV）2330 三支端點的真回應，各留幾期
// Run: node scripts/check-blog-chart.mjs
import assert from 'node:assert/strict'
import { trimEmptyEnds } from '../app/utils/metric-history-points.ts'
import { dividendPath, securityPath } from '../shared/utils/hub-slugs.ts'
import { stockMetricPath } from '../shared/utils/metric-pages.ts'
import { withPeriodFacts } from '../shared/utils/metrics-history.ts'

// 網站裡是自動匯入的
Object.assign(globalThis, { trimEmptyEnds, dividendPath, securityPath, stockMetricPath, withPeriodFacts })
const { blogBodySegments, blogChartLatestPath, blogChartModel } = await import('../app/utils/blog-chart.ts')

const { yieldData, revenueData, metricsData } = {"yieldData":{"symbol":"2330","metricCode":"liveCashDividendYield","sampling":"monthEnd","lookbackYears":10,"total":121,"periodRange":{"earliest":{"tradeDate":"2016-12-30"},"latest":{"tradeDate":"2026-12-04"}},"entries":[{"tradeDate":"2016-10-31","value":null,"nullReason":"insufficient_history"},{"tradeDate":"2016-12-30","value":3.31,"nullReason":null},{"tradeDate":"2017-01-24","value":3.23,"nullReason":null},{"tradeDate":"2017-02-24","value":3.7,"nullReason":null}]},"revenueData":{"symbol":"2330","total":166,"hasMore":true,"entries":[{"yearMonth":"2024-11","generatedDate":null,"sectorName":null,"currentMonthRevenue":276058358,"lastYearSameMonthRevenue":206026179,"yoyChangePct":33.99,"yoyChangePctNullReason":null,"momChangePct":-12.15,"momChangePctNullReason":null,"cumulativeRevenue":2616144592,"cumulativeLastYearRevenue":1985435975,"cumulativeChangePct":31.77,"cumulativeChangePctNullReason":null,"note":null,"notes":[]},{"yearMonth":"2024-12","generatedDate":null,"sectorName":null,"currentMonthRevenue":278163107,"lastYearSameMonthRevenue":176299866,"yoyChangePct":57.78,"yoyChangePctNullReason":null,"momChangePct":0.76,"momChangePctNullReason":null,"cumulativeRevenue":2894307699,"cumulativeLastYearRevenue":2161735841,"cumulativeChangePct":33.89,"cumulativeChangePctNullReason":null,"note":"因先進製程產品需求增加所致。","notes":[]},{"yearMonth":"2025-01","generatedDate":null,"sectorName":null,"currentMonthRevenue":293288038,"lastYearSameMonthRevenue":215785127,"yoyChangePct":35.92,"yoyChangePctNullReason":null,"momChangePct":5.44,"momChangePctNullReason":null,"cumulativeRevenue":293288038,"cumulativeLastYearRevenue":215785127,"cumulativeChangePct":35.92,"cumulativeChangePctNullReason":null,"note":null,"notes":[]}]},"metricsData":{"symbol":"2330","metricCodes":["roe","roa"],"timeframe":"TTM","total":55,"hasMore":true,"periodRange":{"roe":{"earliest":{"fiscalYear":2014,"fiscalQuarter":1},"latest":{"fiscalYear":2026,"fiscalQuarter":3}},"roa":{"earliest":{"fiscalYear":2014,"fiscalQuarter":1},"latest":{"fiscalYear":2026,"fiscalQuarter":3}}},"entries":[{"fiscalYear":2025,"fiscalQuarter":2,"dataType":"2","values":{"roe":{"value":34.4,"nullReason":null,"knowledgeDate":"2025-08-12","knowledgeDateIsFallback":false,"formulaVersion":3,"restated":null,"shareBasisDate":null},"roa":{"value":22.13,"nullReason":null,"knowledgeDate":"2025-08-12","knowledgeDateIsFallback":false,"formulaVersion":3,"restated":null,"shareBasisDate":null}},"notes":[]},{"fiscalYear":2025,"fiscalQuarter":1,"dataType":"2","values":{"roe":{"value":32.3,"nullReason":null,"knowledgeDate":"2025-05-13","knowledgeDateIsFallback":false,"formulaVersion":3,"restated":null,"shareBasisDate":null},"roa":{"value":20.61,"nullReason":null,"knowledgeDate":"2025-05-13","knowledgeDateIsFallback":false,"formulaVersion":3,"restated":null,"shareBasisDate":null}},"notes":[]},{"fiscalYear":2024,"fiscalQuarter":4,"dataType":"2","values":{"roe":{"value":30.61,"nullReason":null,"knowledgeDate":"2025-02-12","knowledgeDateIsFallback":false,"formulaVersion":3,"restated":null,"shareBasisDate":null},"roa":{"value":19.45,"nullReason":null,"knowledgeDate":"2025-02-12","knowledgeDateIsFallback":false,"formulaVersion":3,"restated":null,"shareBasisDate":null}},"notes":[]}],"absentPeriods":[]}}
// 業務中台的屬性跳脫
const attr = value => JSON.stringify(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll("'", '&#39;')
const figure = (spec, caption = spec.caption) => `<figure class="blog-chart" data-chart="${attr(spec)}"><figcaption>${caption}</figcaption></figure>`
const yieldSpec = { symbol: '2330', endpoint: 'dividend-yield-history', query: { lookbackYears: 10, metricCode: 'liveCashDividendYield' }, caption: '近十年現金殖利率（月底取樣）', data: yieldData, asOf: '2026-12-07' }
const revenueSpec = { symbol: '2330', endpoint: 'monthly-revenue-history', query: { limit: 24 }, view: 'yoy', caption: '近兩年月營收年增率', data: revenueData, asOf: '2026-12-07' }
const metricsSpec = { symbol: '2330', endpoint: 'metrics-history', query: { limit: 8, metricCodes: 'roe,roa', timeframe: 'TTM' }, caption: '近八季 ROE 與 ROA（近四季合計）', data: metricsData, asOf: '2026-12-07' }

// 切開：HTML、圖、HTML、圖；圖說讀 figcaption（跳脫的字還原），JSON 讀不懂的那一張 spec 是 null
const html = `<h2>殖利率</h2><p>台積電 &amp; 殖利率</p>${figure(yieldSpec)}<p>月營收</p>${figure(revenueSpec, "近兩年 &lt;年增率&gt;")}<figure class="blog-chart" data-chart="{oops"><figcaption>壞掉的</figcaption></figure><p>結尾</p>`
const segments = blogBodySegments(html)
assert.deepEqual(segments.map(segment => segment.kind), ['html', 'chart', 'html', 'chart', 'chart', 'html'])
assert.equal(segments[0].html, '<h2>殖利率</h2><p>台積電 &amp; 殖利率</p>')
assert.equal(segments[1].spec.endpoint, 'dividend-yield-history')
assert.equal(segments[3].caption, '近兩年 <年增率>')
assert.equal(segments[4].spec, null)
assert.equal(segments[4].caption, '壞掉的')
assert.deepEqual(blogBodySegments('<p>沒有圖</p>'), [{ kind: 'html', html: '<p>沒有圖</p>' }])

// 殖利率：前面沒有值的月拿掉
const yieldModel = blogChartModel(segments[1].spec)
assert.equal(yieldModel.kind, 'yield')
assert.equal(yieldModel.entries.length, 3)
assert.equal(blogChartLatestPath(yieldModel), '/stock/2330/dividend')
// 月營收：view yoy 畫年增率，沒有 view 畫金額
const revenueModel = blogChartModel(segments[3].spec)
assert.deepEqual([revenueModel.kind, revenueModel.measure, revenueModel.entries.length], ['revenue', 'yoy', 3])
assert.equal(blogChartLatestPath(revenueModel), '/stock/2330/monthly-revenue-growth')
assert.equal(blogChartModel({ ...revenueSpec, view: undefined }).measure, 'amount')
// 指標走勢：由舊到新、代號照 query
const metricsModel = blogChartModel(metricsSpec)
assert.deepEqual(metricsModel.codes, ['roe', 'roa'])
assert.deepEqual(metricsModel.entries.map(entry => `${entry.fiscalYear}Q${entry.fiscalQuarter}`), [...metricsData.entries].reverse().map(entry => `${entry.fiscalYear}Q${entry.fiscalQuarter}`))
assert.equal(blogChartLatestPath(metricsModel), '/stock/2330/roe')
// 更正接到那一期的每一格、沒申報的期別補成缺口，跟個股頁一樣（2026-12-16）
const correction = { code: 'financial_report_corrected', announcementDate: '2025-05-20' }
const withFacts = blogChartModel({ ...metricsSpec, data: { ...metricsData, entries: metricsData.entries.filter(entry => entry.fiscalQuarter !== 1).map(entry => (entry.fiscalYear === 2024 ? { ...entry, notes: [correction] } : entry)), absentPeriods: [{ fiscalYear: 2025, fiscalQuarter: 1, nullReason: 'no_filing' }] } })
assert.deepEqual(withFacts.entries.map(entry => [entry.fiscalQuarter, entry.values.roe.value, entry.values.roe.nullReason]), [[4, 30.61, null], [1, null, 'no_filing'], [2, 34.4, null]])
assert.deepEqual(withFacts.entries[0].values.roe.notes, [correction])

// 讀不懂的整張不畫：沒有 data、端點不在清單、杜邦（第一版不畫）、代號 4 個、view 給錯端點、代號不像股票
for (const spec of [
  { ...yieldSpec, data: undefined },
  { ...yieldSpec, endpoint: 'valuation-river' },
  { ...metricsSpec, view: 'dupont' },
  { ...metricsSpec, query: { ...metricsSpec.query, metricCodes: 'roe,roa,roic,eps' } },
  { ...yieldSpec, view: 'yoy' },
  { ...yieldSpec, symbol: '../x' },
  { ...revenueSpec, data: { entries: [{ month: '2024-11' }] } },
  null
]) assert.equal(blogChartModel(spec), null)

console.log('PASS: blog chart')
