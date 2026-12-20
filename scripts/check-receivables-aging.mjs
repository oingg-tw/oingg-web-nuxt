// 應收帳款帳齡（app/utils/receivables-aging.ts）：圖層名稱與順序、各層占比、答句，用 DEV 實測的三種口徑
// Run: node scripts/check-receivables-aging.mjs
import assert from 'node:assert/strict'
import { agingAnswer, agingChartLayers, agingGap, agingHasData, agingLayerNames, agingOverdueAmounts, agingOverdueShares, agingPartial, agingRowLabel, agingShares, hasOverdueRatio, isAllNotOverdueStated } from '../app/utils/receivables-aging.ts'

const money = thousand => `${(thousand / 100000).toFixed(2)}億元`
const bucket = (label, kind, group, fromDays, toDays, amount) => ({ label, kind, group, fromDays, toDays, amount })

// 2330 2026 Q3：逾期口徑；「逾期31天以上」跨段（group null）照它自己的天數
const tsmc = { fiscalYear: 2026, fiscalQuarter: 3, agingBasis: 'overdue', total: 476126961, overdueRatio: 2.76, overdueRatioNullReason: null, allowance: -815202, buckets: [
  bucket('未 逾 期', 'not_overdue', 'not_overdue', null, null, 462964446), bucket('逾期30天內', 'overdue', 'overdue_1_30', 1, 30, 13162512), bucket('逾期31天以上', 'overdue', null, 31, null, 3)
] }
assert.deepEqual(agingLayerNames([tsmc]), ['未逾期', '逾期 1～30 天', '逾期 31 天以上'])
assert.equal(agingRowLabel(tsmc.buckets[0]), '未逾期')
assert.equal(agingShares(tsmc)['未逾期'].toFixed(2), '97.24')
assert.equal(agingAnswer(tsmc, money), '2026 Q3 應收帳款有 97.24% 還沒逾期，逾期占 2.76%；備抵損失 8.15億元。')

// 2317：「90天內」跨 1～30 與 31～90，照天數寫，181 天以上的三列併成一層，順序照天數
const foxconn = { fiscalYear: 2026, fiscalQuarter: 3, agingBasis: 'overdue', total: 1000, overdueRatio: 2.5, overdueRatioNullReason: null, allowance: null, buckets: [
  bucket('未逾期', 'not_overdue', 'not_overdue', null, null, 900), bucket('90天內', 'overdue', null, 1, 90, 40), bucket('91-180天', 'overdue', 'overdue_91_180', 91, 180, 10),
  bucket('181-270天', 'overdue', 'overdue_181_plus', 181, 270, 20), bucket('270-360天', 'overdue', 'overdue_181_plus', 270, 360, 10), bucket('361天以上', 'overdue', 'overdue_181_plus', 361, null, 20)
] }
assert.deepEqual(agingLayerNames([foxconn]), ['未逾期', '逾期 1～90 天', '逾期 91～180 天', '逾期 181 天以上'])
assert.equal(agingShares(foxconn)['逾期 181 天以上'], 5)
assert.equal(agingAnswer(foxconn, money), '2026 Q3 應收帳款有 97.50% 還沒逾期，逾期占 2.50%。')
// 逾期圖：只取逾期的層，各段占未逾期加逾期，加起來就是逾期占比；有個別評估那一段時不算進分母
assert.deepEqual(agingLayerNames([foxconn], ['overdue']), ['逾期 1～90 天', '逾期 91～180 天', '逾期 181 天以上'])
const overdueShares = agingOverdueShares(foxconn)
assert.equal(Object.values(overdueShares).reduce((a, b) => a + b, 0).toFixed(2), '10.00')
const withIndividual = { ...foxconn, buckets: [...foxconn.buckets, bucket('個別評估', 'individual', null, null, null, 1000)] }
assert.equal(agingOverdueShares(withIndividual)['逾期 181 天以上'], 5)
assert.equal(hasOverdueRatio([foxconn]), true)
// 只寫一個天數的逾期（「逾期90天」，group 與天數都是 null）排在逾期的最後
const single = { ...foxconn, buckets: [bucket('逾期90天', 'overdue', null, null, null, 5), ...foxconn.buckets] }
assert.deepEqual(agingLayerNames([single], ['overdue']), ['逾期 1～90 天', '逾期 91～180 天', '逾期 181 天以上', '逾期90天'])
// 只列逾期、沒有未逾期的那一季（overdue_only）沒有逾期占比：照列算會是逾期 100%，所以看的是逾期占比
const overdueOnly = { ...foxconn, agingBasis: 'overdue_only', overdueRatio: null, overdueRatioNullReason: 'no_not_overdue_row', buckets: foxconn.buckets.filter(item => item.kind === 'overdue') }
assert.equal(Object.values(agingOverdueShares(overdueOnly)).reduce((a, b) => a + b, 0), 100)
assert.equal(hasOverdueRatio([overdueOnly]), false)
// 2324 2026 Q3：只列逾期，total 是逾期合計，答句不寫「應收帳款總額」
const compal = { fiscalYear: 2026, fiscalQuarter: 3, agingBasis: 'overdue_only', total: 1878428, overdueRatio: null, overdueRatioNullReason: 'no_not_overdue_row', allowance: null, buckets: [
  bucket('逾期1~180天', 'overdue', null, 1, 180, 1876201), bucket('逾期181~365天', 'overdue', 'overdue_181_plus', 181, 365, 2056), bucket('逾期365天以上', 'overdue', 'overdue_181_plus', 365, null, 171)
] }
assert.equal(agingAnswer(compal, money), '2026 Q3 逾期的應收帳款合計 18.78億元。')

// 1101：發票日口徑，寫「帳齡」、不算逾期占比，答句寫帳齡最短那一段
const tcc = { fiscalYear: 2026, fiscalQuarter: 3, agingBasis: 'invoice_age', total: 35699491, overdueRatio: null, overdueRatioNullReason: 'invoice_age_basis', allowance: null, coversAllReceivables: true, buckets: [
  bucket('91～180天', 'invoice_age', null, 91, 180, 9462513), bucket('0～90天', 'invoice_age', null, 0, 90, 25684763)
] }
assert.deepEqual(agingLayerNames([tcc]), ['帳齡 0～90 天', '帳齡 91～180 天'])
assert.equal(agingAnswer(tcc, money), '2026 Q3 應收帳款有 71.95% 帳齡在 0～90 天。')
assert.equal(hasOverdueRatio([tcc]), false)

// 1104：同一段各季的寫法不同，圖上是同一層；沒有天數的（「立帳日~30天」）照申報的寫法，只統一「～」
const spelled = (...labels) => ({ ...tcc, buckets: labels.map(([label, from, to]) => bucket(label, 'invoice_age', null, from, to, 1)) })
assert.deepEqual(agingLayerNames([spelled(['31天~60天', 31, 60], ['366天以上（註）', 366, null]), spelled(['31天～60天', 31, 60], ['366天以上(注)', 366, null]), spelled(['31-60天', 31, 60])]), ['帳齡 31～60 天', '帳齡 366 天以上'])
assert.deepEqual(agingLayerNames([spelled(['立帳日~30天', null, null]), spelled(['立帳日～30天', null, null])]), ['帳齡 立帳日～30天'])

// 1213 2024 Q1：只申報「90天以上」（數據中台 12-20：total 只是揭露的分段合計，coversAllReceivables false）→ 不寫總額、分布圖留白
const partial = { ...tcc, fiscalYear: 2024, fiscalQuarter: 1, total: 0, allowance: 0, coversAllReceivables: false, buckets: [bucket('90天以上', 'invoice_age', null, 90, null, 0)] }
assert.equal(agingPartial(partial), true)
assert.equal(agingAnswer(partial, money), '2024 Q1 財報只揭露帳齡 90 天以上的應收帳款，合計 0.00億元。')
assert.equal(agingGap(partial, 'distribution'), true)
assert.equal(agingPartial(tcc), false)
// 只列逾期的季也是 false，但不算「只揭露一部分天期」（那種寫逾期合計）
assert.equal(agingPartial({ ...compal, coversAllReceivables: false }), false)

// 1213 2025 Q1 起：財報沒有帳齡表、只說明都沒有逾期（all_not_overdue_stated，逾期占比 0、沒有分段）→ 逾期圖畫 0、不留白，答句照寫那一句
const allCurrent = { fiscalYear: 2026, fiscalQuarter: 3, agingBasis: 'all_not_overdue_stated', total: null, overdueRatio: 0, overdueRatioNullReason: null, allowance: null, coversAllReceivables: true, buckets: [] }
assert.equal(isAllNotOverdueStated(allCurrent), true)
// 頁面切頭尾空季時算有資料（不然 1213 最新 7 季被切掉、圖停在 2024 Q1）；2018 的空季照舊算沒有
assert.equal(agingHasData(allCurrent), true)
assert.equal(agingHasData({ ...allCurrent, agingBasis: null, overdueRatio: null, overdueRatioNullReason: 'not_in_filing_format', coversAllReceivables: null }), false)
assert.equal(agingAnswer(allCurrent, money), '2026 Q3 財報沒有帳齡表，只說明應收帳款都沒有逾期。')
assert.equal(agingGap(allCurrent, 'overdue'), false)
const mixed = agingChartLayers([foxconn, allCurrent])
assert.equal(mixed.mode, 'overdue')
assert.deepEqual(mixed.layers.map(layer => layer.values[1]), [0, 0, 0])

// 解析不了的分段：沒有占比，寫總額
const unparsed = { ...tcc, agingBasis: 'unparsed', overdueRatioNullReason: 'unparsed_rows', buckets: [bucket('逾期365天', 'unknown', null, null, null, 100)] }
assert.equal(agingAnswer(unparsed, money), '2026 Q3 應收帳款總額 356.99億元。')

// 2201 2026 Q3：照信用風險階段揭露（數據中台公式第 2 版），階段照申報順序、排在個別評估與其他前面；沒有逾期占比，答句寫總額
const yulon = { fiscalYear: 2026, fiscalQuarter: 3, agingBasis: 'credit_stage', total: 188783584, overdueRatio: null, overdueRatioNullReason: 'credit_stage_basis', allowance: null, buckets: [
  bucket('簡化作法', 'other', null, null, null, 5128111), bucket('12個月預期信用損失', 'credit_stage', null, null, null, 178516197),
  bucket('信用風險已顯著增加者', 'credit_stage', null, null, null, 3008082), bucket('已信用減損者', 'individual', null, null, null, 2131194)
] }
assert.deepEqual(agingLayerNames([yulon]), ['12個月預期信用損失', '信用風險已顯著增加者', '已信用減損者', '簡化作法'])
assert.equal(hasOverdueRatio([yulon]), false)
assert.equal(agingAnswer(yulon, money), '2026 Q3 應收帳款總額 1887.84億元。')

// 2018 整年的申報格式沒有帳齡表（數據中台 not_in_filing_format，沒有分段）：兩種圖都是 null、留白，不畫成 0
const formatGap = { fiscalYear: 2018, fiscalQuarter: 4, agingBasis: null, total: null, overdueRatio: null, overdueRatioNullReason: 'not_in_filing_format', allowance: null, buckets: [] }
const overdueChart = agingChartLayers([foxconn, formatGap, overdueOnly])
assert.equal(overdueChart.mode, 'overdue')
assert.deepEqual(overdueChart.layers.map(layer => layer.name), ['逾期 1～90 天', '逾期 91～180 天', '逾期 181 天以上'])
assert.deepEqual(overdueChart.layers.find(layer => layer.name === '逾期 181 天以上').values, [5, null, null])
const distributionChart = agingChartLayers([tcc, formatGap])
assert.equal(distributionChart.mode, 'distribution')
assert.deepEqual(distributionChart.layers.map(layer => [layer.name, layer.values[1]]), [['帳齡 0～90 天', null], ['帳齡 91～180 天', null]])
assert.equal(distributionChart.layers[0].values[0].toFixed(2), '71.95')
assert.equal(agingGap(formatGap, 'distribution'), true)
assert.equal(agingGap(tcc, 'distribution'), false)
// 分布圖的只列逾期那一季（1101 的 2017 只列已逾期未減損，之後照發票日）也留白：照列算是 100%，它的分段也不進圖例
const distributionWithOverdueOnly = agingChartLayers([overdueOnly, tcc])
assert.equal(distributionWithOverdueOnly.mode, 'distribution')
assert.deepEqual(distributionWithOverdueOnly.layers.map(layer => [layer.name, layer.values[0]]), [['帳齡 0～90 天', null], ['帳齡 91～180 天', null]])
assert.equal(agingGap(overdueOnly, 'distribution'), true)

// 金額圖：區間裡沒有逾期占比、最新一季有分段的只列逾期（2324 全部是；9925 之前照發票日，2020Q3 起只列逾期）。值是千元，其他口徑的季留白
assert.deepEqual(agingOverdueAmounts(compal), { '逾期 1～180 天': 1876201, '逾期 181 天以上': 2227 })
const amountChart = agingChartLayers([formatGap, compal])
assert.equal(amountChart.mode, 'amounts')
assert.deepEqual(amountChart.layers.map(layer => [layer.name, layer.values]), [['逾期 1～180 天', [null, 1876201]], ['逾期 181 天以上', [null, 2227]]])
const switchedChart = agingChartLayers([tcc, compal])
assert.equal(switchedChart.mode, 'amounts')
assert.deepEqual(switchedChart.layers.map(layer => layer.values[0]), [null, null])
assert.equal(agingGap(tcc, 'amounts'), true)
assert.equal(agingGap(compal, 'amounts'), false)

console.log('check-receivables-aging: ok')
