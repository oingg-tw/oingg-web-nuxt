// 被藏起來的指標 → 留下來的那一支（app/utils/replaced-metrics.ts）要對得上型錄：兩邊都還在、單位一樣（條件的數字照搬才有意義）。
// 上游改名（例如等著要改名的那 9 支）時這支會先紅。Run: 本機 dev（:3000）開著，node scripts/check-replaced-metrics.mjs
import assert from 'node:assert/strict'
import { COMING_METRICS, PICKER_REMOVED_METRICS, PICKER_UNLISTED_METRICS, REPLACED_METRICS, SCORE_METRICS, SIX_DIMENSION_METRICS, pickerHides, replacedField, replacedFields } from '../app/utils/replaced-metrics.ts'

// 挑選器：分數照單位判斷，有常用範圍才列（2026-12-21：新的 0／1 分數不在 SCORE_METRICS 那張表也要藏）
assert.equal(pickerHides({ key: 'weeklyMacdDifPositive', unit: '分' }), true)
assert.equal(pickerHides({ key: 'grossMarginRising', unit: '分', rangePresets: [{}] }), false)
assert.equal(pickerHides({ key: 'piotroskiFScore', unit: '分', rangePresets: [] }), true)
assert.equal(pickerHides({ key: 'roe', unit: '%' }), false)
assert.equal(pickerHides({ key: 'yieldOnCost', unit: '%' }), true)
assert.equal(pickerHides({ key: 'peRatioExchangeBasis', unit: '倍', isFilterable: false }), true)
assert.equal(pickerHides({ key: 'latestExDividendDate', unit: null, kind: 'date', isFilterable: false }), false)
assert.equal(pickerHides({ key: 'threeMarginsRising', unit: '分', rangePresets: [{ min: 3 }] }), true)
assert.equal(pickerHides({ key: 'grossMarginRising', unit: '分', rangePresets: [{ min: 1 }] }), false)
assert.equal(pickerHides({ key: Object.keys(REPLACED_METRICS)[0], unit: '%' }), true)

const base = process.env.BASE ?? 'http://localhost:3000'
const catalog = await (await fetch(`${base}/api/hub/filter-schema`)).json()
const metrics = new Map(catalog.categories.flatMap(category => category.metrics).map(metric => [metric.key, metric]))
for (const [hidden, target] of Object.entries(REPLACED_METRICS)) {
  const [targetKey, targetField] = target.split('.')
  const from = metrics.get(hidden)
  const to = metrics.get(targetKey)?.fields.find(field => field.key === targetField)
  assert.ok(from, `${hidden} 不在型錄裡`)
  assert.ok(to, `${target} 不在型錄裡`)
  assert.ok(from.fields.every(field => field.unit === to.unit), `${hidden}（${from.fields.map(field => field.unit)}）跟 ${target}（${to.unit}）單位不同`)
}
// 只藏不換的也要還在型錄裡：上游改名或拿掉時，表上的名字就過期了
const coming = COMING_METRICS.filter(key => !metrics.has(key))
if (coming.length) console.log(`還沒進型錄：${coming.join('、')}`)
for (const key of PICKER_UNLISTED_METRICS) assert.ok(metrics.has(key) || coming.includes(key), `${key} 不在型錄裡`)
// 官方欄位範本是業務中台的資料，這張表一改就可能過期（11-01 改留即時股價淨值比，範本舊了四天才發現）。沒有欄位組合的帳號（新帳號的第一個畫面）直接
// 讀總覽範本，網站換不到，紅了要請業務中台改範本（同它的 migration 0013）
const { templates } = await (await fetch(`${base}/api/core/screener/column-preset-templates`)).json()
assert.ok(templates.length, '讀不到官方欄位範本')
for (const { key, fields } of templates) assert.deepEqual(replacedFields(fields), fields, `官方欄位範本 ${key} 還有被藏起來的指標`)
// 只藏不換的指標也不留在官方範本裡（2026-11-10，使用者選「請業務中台拿掉這些範本」）：挑選器加不回來的條件與欄位，範本也不該帶。紅了要請業務中台改
const unlisted = field => PICKER_UNLISTED_METRICS.includes(field.split('.')[0])
for (const { key, fields } of templates) assert.ok(!fields.some(unlisted), `官方欄位範本 ${key} 用到藏起來的指標：${fields.filter(unlisted).join('、')}`)
// 個股輪廓的總分與五個面向能自己挑，但不當任何預設（總分 2026-12-05 使用者：「不要讓它是任何情況的預設值」；五個面向 12-07 放回挑選器時同一條）
const profileMetric = field => ['profileTotalPercentile', ...SIX_DIMENSION_METRICS].includes(field.split('.')[0])
// 觀察清單與持股指標檢視的普通股「基本欄位」＝篩選的總覽，一模一樣（2026-12-08 起收盤價也在，觀察清單沒有固定欄）：範本改了這裡跟著改
const { COMMON_BASIC_FIELDS } = await import('../app/composables/watchlist/useWatchlistColumns.ts')
const overview = templates.find(template => template.key === 'overview')
assert.deepEqual(COMMON_BASIC_FIELDS, overview.fields, `普通股基本欄位跟官方總覽對不上：總覽是 ${overview.fields.join('、')}`)
for (const { key, fields } of templates) assert.ok(!fields.some(profileMetric), `官方欄位範本 ${key} 用到個股輪廓：${fields.filter(profileMetric).join('、')}`)
const { templates: screenerTemplates } = await (await fetch(`${base}/api/core/screener/templates`)).json()
// 篩選範本 2026-11-24 起可以用分數（SCORE_METRICS，使用者「開放分數型指標給新範本用」）；其他藏起來的、以及會被換成另一支的（例如
// pbRatio 會換成即時股價淨值比，範本的條件就跟說明對不上）照舊不行
const notForScreenerTemplates = field => (unlisted(field) && !SCORE_METRICS.includes(field.split('.')[0])) || PICKER_REMOVED_METRICS.includes(field.split('.')[0])
const replaced = field => field.split('.')[0] in REPLACED_METRICS
for (const { name, filters } of screenerTemplates) {
  assert.ok(!filters.some(filter => notForScreenerTemplates(filter.field)), `官方篩選範本「${name}」用到藏起來的指標：${filters.map(filter => filter.field).filter(notForScreenerTemplates).join('、')}`)
  assert.ok(!filters.some(filter => profileMetric(filter.field)), `官方篩選範本「${name}」用到個股輪廓：${filters.map(filter => filter.field).filter(profileMetric).join('、')}`)
  assert.ok(!filters.some(filter => replaced(filter.field)), `官方篩選範本「${name}」用到會被換掉的指標（請改用留下來的那一支）：${filters.map(filter => filter.field).filter(replaced).join('、')}`)
}
// 換完去掉重複、留前面那一個位置；不在表上的照舊
assert.deepEqual(replacedFields(['stock.price', 'pegRatio.TTM', 'roe.TTM', 'livePegRatio.EOD', 'peRatioRiverBand.1Y_1D']), ['stock.price', 'livePegRatio.EOD', 'roe.TTM', 'peRatioRiverBand.1Y_1D'])
// 改名的欄位 id 整個換（類股 sector.code → sector.name，2026-11-16）：存檔與舊連結裡的類股欄位照樣畫得出來
assert.equal(replacedField('sector.code'), 'sector.name')
assert.deepEqual(replacedFields(['sector.code', 'sector.name']), ['sector.name'])
console.log('PASS: replaced metrics')
