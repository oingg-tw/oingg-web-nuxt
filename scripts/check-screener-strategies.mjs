// 官方篩選範本（shared/utils/hub-slugs.ts 的 officialTemplates）與選股策略頁的出處說明。Run: node scripts/check-screener-strategies.mjs
import assert from 'node:assert/strict'
import { strategyIntro } from '../app/utils/screener-strategies.ts'
import { conditionSpreadText } from '../app/utils/screener-value.ts'
import { currentTemplateSlug, officialTemplates } from '../shared/utils/hub-slugs.ts'

// 範本只帶指標、不帶數字（2026-12-22）：上游還帶著門檻也清掉，勾選的條件（市場別）照舊；照回測挑的不列；帶方向的舊代稱換成新的
const market = { field: 'market.EOD', min: null, max: null, exclude: false, values: ['sii', 'otc'] }
assert.deepEqual(officialTemplates([
  { slug: 'low-pe-low-pb', filters: [{ field: 'exchangePeRatio.EOD', min: 0, max: 12, exclude: false, values: null }, market] },
  { slug: 'growth-breakout', filters: [] },
  { slug: 'revenue-eps-growth', filters: [{ field: 'epsGrowthRate.Q', min: 20, max: null, exclude: false, values: null }] }
]), [
  { slug: 'pe-pb', filters: [{ field: 'exchangePeRatio.EOD', min: null, max: null, exclude: false, values: null }, market] },
  { slug: 'revenue-eps-growth', filters: [{ field: 'epsGrowthRate.Q', min: null, max: null, exclude: false, values: null }] }
])
assert.equal(currentTemplateSlug('low-beta-dividend'), 'beta-yield')
assert.equal(currentTemplateSlug('pe-pb'), 'pe-pb')

// 出處說明：「——」後面那段；沒有就整段
assert.equal(strategyIntro('股價淨值比、Piotroski F 分數——F 分數出自 Joseph Piotroski 2000 年的論文。'), 'F 分數出自 Joseph Piotroski 2000 年的論文。')
assert.equal(strategyIntro('只有一句說明'), '只有一句說明')
assert.equal(strategyIntro(null), '')

// 填數字的地方那一句分布：缺哪一個少寫那一段，都沒有就不寫；0 是有值
const times = value => `${value}倍`
assert.equal(conditionSpreadText({ p20: 10.27, p50: 16.2, p80: 31.09 }, times), '全部上市櫃公司：最低的兩成在 10.27倍以下，中位數 16.2倍，最高的兩成在 31.09倍以上。')
assert.equal(conditionSpreadText({ p20: 0, p80: 5 }, times), '全部上市櫃公司：最低的兩成在 0倍以下，最高的兩成在 5倍以上。')
assert.equal(conditionSpreadText({ p20: null, p50: null, p80: null }, times), null)

console.log('PASS: screener strategies')
