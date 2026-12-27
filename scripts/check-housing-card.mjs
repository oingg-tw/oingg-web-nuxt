// 全國房市卡片的月份與文字（app/utils/housing-card.ts）。數字是 2026-12-28 業務中台 DEV 的真資料。Run: node scripts/check-housing-card.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { housingHead, housingMonths, yearChangeText } from '../app/utils/housing-card.ts'

const sale = (period, buildingCount12m, buildingCount12mYoyChangePct) => ({ period, values: { buildingCount12m, buildingCount12mYoyChangePct } })
const permit = (period, floorAreaSqm12m, floorArea12mYoyChangePct) => ({ period, values: { floorAreaSqm12m, floorArea12mYoyChangePct } })
const page = {
  series: [sale('2026-07', null, null), sale('2026-08', 257664, -9.23), sale('2026-09', 259978, -5.25), sale('2026-10', 260693, -3.22), sale('2026-11', null, null)],
  second: [permit('2026-09', 1390.1, -28.4), permit('2026-10', 1373.6671, -29.52)]
}
// 從兩支都有值的那個月開始；移轉還沒公布的月份留空
assert.deepEqual(housingMonths(page).map(month => month.period), ['2026-09', '2026-10', '2026-11'])
assert.deepEqual(housingMonths(page)[1], { period: '2026-10', sales: 26.0693, salesYoy: -3.22, area: 1373.6671, areaYoy: -29.52 })
assert.equal(housingHead(page), '26.1萬棟（年減 3.2%）')
assert.equal(yearChangeText(4), '（年增 4.0%）')
assert.equal(yearChangeText(null), '')
assert.deepEqual(housingMonths({ series: page.series }), [], '建照那一支讀不到就不畫')
assert.equal(housingHead(null), '')
console.log('check-housing-card: ok')
