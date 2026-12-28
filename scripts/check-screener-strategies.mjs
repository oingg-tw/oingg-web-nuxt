// 官方篩選範本（shared/utils/hub-slugs.ts 的 officialTemplates）與選股策略頁的出處說明。Run: node scripts/check-screener-strategies.mjs
import assert from 'node:assert/strict'
import { strategyIntro, strategyRange } from '../app/utils/screener-strategies.ts'
import { minusSign } from '../shared/utils/number-format.ts'
import { currentTemplateSlug, officialTemplates } from '../shared/utils/hub-slugs.ts'

Object.assign(globalThis, { minusSign })

// 數字照上游給的帶進來（2026-12-28）；照回測挑的不列；帶方向的舊代稱換成新的
const filters = [{ field: 'exchangePeRatio.EOD', min: 0, max: 12, exclude: false, values: null }, { field: 'market.EOD', min: null, max: null, exclude: false, values: ['sii', 'otc'] }]
assert.deepEqual(officialTemplates([{ slug: 'low-pe-low-pb', filters }, { slug: 'growth-breakout', filters: [] }, { slug: 'revenue-eps-growth', filters: [] }]), [{ slug: 'pe-pb', filters }, { slug: 'revenue-eps-growth', filters: [] }])
assert.equal(currentTemplateSlug('low-beta-dividend'), 'beta-yield')
assert.equal(currentTemplateSlug('pe-pb'), 'pe-pb')

// 出處說明：「——」後面那段；沒有就整段
assert.equal(strategyIntro('股價淨值比、Piotroski F 分數——F 分數出自 Joseph Piotroski 2000 年的論文。'), 'F 分數出自 Joseph Piotroski 2000 年的論文。')
assert.equal(strategyIntro('只有一句說明'), '只有一句說明')
assert.equal(strategyIntro(null), '')

// 選股策略頁的範圍：0 是有值，負號用「−」，沒有數字的不寫
const range = (min, max, unit) => strategyRange({ min, max }, unit).replaceAll('\u2060', '')
assert.equal(range(0, 1.5, '倍'), '0～1.5倍')
assert.equal(range(20, null, '%'), '20%\u00A0以上')
assert.equal(range(7, null, '分'), '7分以上')
assert.equal(range(null, 0.8, ''), '0.8\u00A0以下')
assert.equal(range(-15, null, '%'), '−15%\u00A0以上')
assert.equal(range(null, null, '%'), '')

console.log('PASS: screener strategies')
