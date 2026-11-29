// 建材營造卡片（app/utils/construction-profile.ts）：放哪幾組、每組的列、卡片前的一句。樣本是 2026-11-29 本機數據中台
// GET /companies/construction-profile 的真實回應（2542 建商、2535 建商兼營造、2546 營造、2504 建材、5508 判斷不了：公開觀測站 11-29 深夜補了它的營建存貨細項，之後 DEV 判成建商，這一份留著當判斷不了的樣本）。
// Run: node scripts/check-construction-profile.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { fixedRateText, formatMoney } from '../shared/utils/number-format.ts'
import { nullReasonShortText } from '../app/utils/metric-null-reason.ts'

Object.assign(globalThis, { fixedRateText, formatMoney, nullReasonShortText })
const { constructionAnswer, constructionGroups, constructionKindText, contractRatioText, groupRows, inventoryParts, sharedRows } = await import('../app/utils/construction-profile.ts')

const part = (amount, sharePct) => ({ amount, sharePct })
const none = { amount: null, sharePct: null }
const missingInventory = { nullReason: 'missing_input', fiscalYear: null, fiscalQuarter: null, inventories: null, landHeldForConstructionSite: none, constructionInProgress: none, buildingsAndLandHeldForSale: none, prepaymentForLandPurchases: none }
const missingCost = { nullReason: 'missing_input', fiscalYear: null, fiscalQuarter: null, currentQuarter: null, yearToDate: null, scope: null }
const profile = (symbol, value, inventory, contract, flag, rest) => ({ symbol, subIndustry: { value, nullReason: value ? null : 'missing_input', fiscalYear: 2026, fiscalQuarter: 3, constructionInventoriesToAssets: inventory, contractAssetsToAssets: contract, developerAndContractor: flag }, ...rest })

const p2542 = profile('2542', 'developer', 68.61, 0, false, {
  inventoryBreakdown: { nullReason: null, fiscalYear: 2026, fiscalQuarter: 3, inventories: 192727461, landHeldForConstructionSite: part(4315918, 2.24), constructionInProgress: part(129134810, 67), buildingsAndLandHeldForSale: part(59251405, 30.74), prepaymentForLandPurchases: part(22723, 0.01) },
  borrowingCostsCapitalised: { nullReason: null, fiscalYear: 2026, fiscalQuarter: 3, currentQuarter: 810325, yearToDate: 2623088, scope: 'total' },
  contractLiabilitiesToContractAssets: { value: null, nullReason: 'low_base', fiscalYear: 2026, fiscalQuarter: 3 }
})
const p2535 = profile('2535', 'developer', 28.05, 23.2, true, {
  inventoryBreakdown: { nullReason: null, fiscalYear: 2026, fiscalQuarter: 3, inventories: 8757679, landHeldForConstructionSite: part(0, 0), constructionInProgress: part(8744759, 99.85), buildingsAndLandHeldForSale: part(12920, 0.15), prepaymentForLandPurchases: part(0, 0) },
  borrowingCostsCapitalised: { nullReason: null, fiscalYear: 2026, fiscalQuarter: 3, currentQuarter: 7305, yearToDate: 14157, scope: 'total' },
  contractLiabilitiesToContractAssets: { value: 0.59, nullReason: null, fiscalYear: 2026, fiscalQuarter: 3 }
})
const p2546 = profile('2546', 'contractor', null, 33.26, false, { inventoryBreakdown: missingInventory, borrowingCostsCapitalised: missingCost, contractLiabilitiesToContractAssets: { value: 0.62, nullReason: null, fiscalYear: 2026, fiscalQuarter: 3 } })
const p2504 = profile('2504', 'building_materials', 0.32, 0, false, {
  inventoryBreakdown: { nullReason: null, fiscalYear: 2026, fiscalQuarter: 3, inventories: 793728, landHeldForConstructionSite: part(0, 0), constructionInProgress: part(0, 0), buildingsAndLandHeldForSale: part(157302, 19.82), prepaymentForLandPurchases: part(0, 0) },
  borrowingCostsCapitalised: { nullReason: null, fiscalYear: 2026, fiscalQuarter: 3, currentQuarter: null, yearToDate: null, scope: null },
  contractLiabilitiesToContractAssets: { value: null, nullReason: 'zero_or_negative_denominator', fiscalYear: 2026, fiscalQuarter: 3 }
})
const p5508 = profile('5508', null, null, 0, false, { inventoryBreakdown: missingInventory, borrowingCostsCapitalised: missingCost, contractLiabilitiesToContractAssets: { value: null, nullReason: 'zero_or_negative_denominator', fiscalYear: 2026, fiscalQuarter: 3 } })

const latest = (value, period = '2026 Q3', nullReason = null) => ({ value, nullReason, period })
const metrics = {
  contractLiabilitiesToShareCapital: latest(220.36), contractAssetsToAssets: latest(23.2), contractLiabilitiesToAssets: latest(13.66),
  deRatio: latest(111.22), debtRatio: latest(61.47), grossMargin: latest(31.5, '近四季'), operatingMargin: latest(-2.4, '近四季'), inventoryDays: latest(65.32, '近四季')
}

// 放哪幾組：分類那一組；兩邊都有的兩組都放，大的在前；判斷不了沒有卡片
assert.deepEqual(constructionGroups(p2542), ['developer'])
assert.deepEqual(constructionGroups(p2535), ['developer', 'contractor'])
assert.deepEqual(constructionGroups(p2546), ['contractor'])
assert.deepEqual(constructionGroups(p2504), ['materials'])
assert.deepEqual(constructionGroups(p5508), [])
assert.deepEqual(constructionGroups(null), [])
assert.deepEqual([p2542, p2535, p2546, p2504].map(constructionKindText), ['建商', '建商兼營造', '營造廠', '建材公司'])

// 存貨組成：0 的不畫，細項沒有就沒有長條
assert.deepEqual(inventoryParts(p2542).map(item => `${item.label} ${item.share}`), ['營建用地 2.24', '在建房地 67', '待售房地 30.74', '預付土地款 0.01'])
assert.deepEqual(inventoryParts(p2535).map(item => item.label), ['在建房地', '待售房地'])
assert.deepEqual(inventoryParts(p2546), [])

// 列：利息是千元換成元；沒有值的寫原因；存貨週轉天數寫「天」。一個數字只寫一次：待售房地的占比在圖例裡，不另列；兩組都放時合約負債占股本
// 是建商那組的大數字，營造那組不再列
assert.deepEqual(groupRows('developer', p2542, metrics), [{ label: '本季計入存貨的利息', value: '8.103億元', period: '2026 Q3' }])
assert.equal(groupRows('developer', p2504, metrics)[0].value, '尚無資料')
assert.deepEqual(groupRows('contractor', p2546, metrics), [{ label: '合約負債占股本', value: '220.36%', period: '2026 Q3' }])
assert.deepEqual(groupRows('contractor', p2535, metrics), [])
assert.deepEqual(groupRows('materials', p2504, metrics).map(row => row.value), ['31.50%', '−2.40%', '65.32 天'])
assert.deepEqual(sharedRows({ ...metrics, deRatio: latest(null, '2026 Q3', 'zero_or_negative_denominator') }).map(row => row.value), ['無法計算', '61.47%'])

// 營業利益率偏離趨勢（數據中台 8b6f4ab）：營造、建材列在自己那組；建商不適用不列；舊回應沒有這個鍵就不列
const trend = (value, nullReason = null) => ({ operatingMarginTrendDeviation: { value, nullReason, fromYear: 2016, toYear: 2025, years: 10 } })
assert.deepEqual(groupRows('contractor', { ...p2546, ...trend(1.39) }, metrics).at(-1), { label: '營業利益率偏離趨勢', value: '1.39 個百分點', period: '2016～2025' })
assert.equal(groupRows('materials', { ...p2504, ...trend(4.83) }, metrics).length, 4)
assert.deepEqual(groupRows('contractor', { ...p2535, ...trend(1.97) }, metrics).map(row => row.label), ['營業利益率偏離趨勢'])
assert.equal(groupRows('materials', { ...p2504, ...trend(null, 'insufficient_history') }, metrics).at(-1).value, '無法計算')
assert.equal(groupRows('materials', p2504, metrics).length, 3)
assert.equal(groupRows('developer', { ...p2542, ...trend(null, 'not_applicable_industry') }, metrics).length, 1)
// 利息：第四季只有全年（寫全年）；附註沒列是 missing_input（寫附註未揭露）
assert.deepEqual(groupRows('developer', { ...p2542, borrowingCostsCapitalised: { nullReason: null, fiscalYear: 2025, fiscalQuarter: 4, currentQuarter: null, yearToDate: 3200000, scope: 'total' } }, metrics)[0], { label: '全年計入存貨的利息', value: '32億元', period: '2025 Q4' })
assert.equal(groupRows('developer', { ...p2504, borrowingCostsCapitalised: { ...p2504.borrowingCostsCapitalised, nullReason: 'missing_input' } }, metrics)[0].value, '附註未揭露')

// 合約負債對合約資產：合約資產太小（low_base）不寫比值
assert.equal(contractRatioText(p2546), '合約負債是合約資產的 0.62 倍')
assert.equal(contractRatioText(p2542), null)

// 卡片前的一句：數字，不寫好壞；至多 80 字
const answers = [p2542, p2535, p2546, p2504].map(item => constructionAnswer(item, metrics))
assert.deepEqual(answers, [
  '合約負債（預收的房地款）是股本的 220.36%，存貨裡待售房地占 30.74%。',
  '建商與營造兩邊都有：營建存貨占總資產 28.05%，合約資產占 23.20%。',
  '合約資產占總資產 23.20%，合約負債是它的 0.62 倍。',
  '有息負債權益比 111.22%，營業利益率（近四季）−2.40%。'
])
for (const answer of answers) assert.ok([...answer].length <= 80, answer)
assert.equal(constructionAnswer(p5508, metrics), null)
assert.equal(constructionAnswer(p2542, { ...metrics, contractLiabilitiesToShareCapital: latest(null, '2026 Q3', 'missing_input') }), '存貨裡待售房地占 30.74%。')

console.log('PASS: construction profile')
