// 總經參考序列頁的資料整理（shared/utils/macro-series.ts）：政策利率換成每月、M2 組成加起來等於 M2、CPI 分項的層級
// Run: node scripts/check-macro-series.mjs
import assert from 'node:assert/strict'
import { cpiTree, exportGoods, m2Composition, policyRateMonths } from '../shared/utils/macro-series.ts'
import { groupThousands } from '../shared/utils/number-format.ts'
import { findMacroPage } from '../shared/utils/macro-pages.ts'

Object.assign(globalThis, { groupThousands })
const { cpiTenYearAnswer, macroSectionAnswer } = await import('../app/utils/macro-text.ts')

// 重貼現率是當月底適用的那一個：月中調整的那個月算新利率；拆款利率沒有的月份是 null；畫到兩者較晚的那個月
const months = policyRateMonths(
  [{ effectiveDate: '2024-03-22', discountRate: 2 }, { effectiveDate: '2023-12-20', discountRate: 1.875 }],
  [{ yearMonth: '2024-01', ratePct: 0.7 }, { yearMonth: '2024-04', ratePct: 0.8 }]
)
assert.deepEqual(months.map(point => `${point.period} ${point.values.discountRate} ${point.values.callLoanRate}`), [
  '2023-12 1.875 null', '2024-01 1.875 0.7', '2024-02 1.875 null', '2024-03 2 null', '2024-04 2 0.8'
])
// 跨年
assert.equal(policyRateMonths([{ effectiveDate: '2025-11-30', discountRate: 1 }], [{ yearMonth: '2026-02', ratePct: 0.5 }]).map(point => point.period).join(','), '2025-11,2025-12,2026-01,2026-02')
assert.deepEqual(policyRateMonths([], []), [])

// M2 組成：2026-09 的真數字（百萬元），六層加起來等於 M2，單位換成億元
const at = (yearMonth, amountMillionNtd) => ({ yearMonth, amountMillionNtd })
const items = [
  ['m2', 71361845], ['currency_held_by_public', 3575963], ['deposit_money_total', 27488496], ['quasi_money_total', 40297386],
  ['time_and_savings_deposits', 22813117], ['foreign_currency_deposits', 9864365], ['postal_savings_deposits', 7240371]
].map(([category, amount]) => ({ category, entries: [at('2026-09', amount)] }))
const [row] = m2Composition(items)
assert.equal(row.period, '2026-09')
assert.equal(row.values.other_quasi_money, 3795.33)
const sum = Object.values(row.values).reduce((total, value) => total + value, 0)
assert.ok(Math.abs(sum - 713618.45) < 0.01, `六層加起來是 M2（${sum}）`)
// 缺一項就算不出其他準貨幣
assert.equal(m2Composition(items.map(item => (item.category === 'postal_savings_deposits' ? { ...item, entries: [at('2026-09', null)] } : item)))[0].values.other_quasi_money, null)

// CPI 分項：七大類 depth 0，往下一層加一；照主計總處的順序；最新一期取最後一個有年增率的
const entry = (yearMonth, yoyChangePct) => ({ yearMonth, yoyChangePct })
const tree = cpiTree([
  { itemCode: 'meat', itemName: '肉類', parentItemName: '食物類', itemOrder: 6, entries: [entry('2026-10', 3.1)] },
  { itemCode: 'total', itemName: '總指數', parentItemName: null, itemOrder: 1, entries: [entry('2026-09', 1.9), entry('2026-10', 2.33)] },
  { itemCode: null, itemName: '生鮮家畜', parentItemName: '肉類', itemOrder: 7, entries: [entry('2026-09', 4), entry('2026-10', null)] },
  { itemName: '食物類', parentItemName: '總指數', itemOrder: 2, entries: [entry('2026-10', 2.05)] }
])
assert.deepEqual(tree.map(item => `${item.name}:${item.depth}:${item.yearMonth}:${item.yoyChangePct}`), ['總指數:-1:2026-10:2.33', '食物類:0:2026-10:2.05', '肉類:1:2026-10:3.1', '生鮮家畜:2:2026-09:4'])
// 鍵是細項代碼（2026-11-25）；代碼是 null 或業務中台還沒轉出這個欄位時用名稱
assert.deepEqual(tree.map(item => item.code), ['total', '食物類', 'meat', '生鮮家畜'])
// 上層代碼優先（46b516b）：上層改了名字，照代碼還是對得到
const coded = cpiTree([
  { itemCode: 'total', itemName: '總指數', parentItemCode: null, parentItemName: null, itemOrder: 1, entries: [entry('2026-10', 2.33)] },
  { itemCode: 'food', itemName: '食物類（新名）', parentItemCode: 'total', parentItemName: '總指數', itemOrder: 2, entries: [entry('2026-10', 2.05)] },
  { itemCode: 'meat', itemName: '肉類', parentItemCode: 'food', parentItemName: '食物類', itemOrder: 3, entries: [entry('2026-10', 3.1)] }
])
assert.deepEqual(coded.map(item => item.depth), [-1, 0, 1])
// 比十年前（2026-12-28）：總指數，跟細項裡漲最多、跌最多的；都沒跌寫漲最少；上游還沒給時不寫
const tenYears = (...changes) => cpiTree([['總指數', null], ['食物類', '總指數'], ['肉類', '食物類'], ['通訊設備', '總指數']].map(([itemName, parentItemName], order) => ({ itemName, parentItemName, itemOrder: order, tenYearChangePct: changes[order], entries: [entry('2026-11', 2)] })))
assert.equal(cpiTenYearAnswer(tenYears(16.24, 23.15, 35.75, -33.61)), '2026-11 的物價比十年前高 16.24%。細項裡漲最多的是肉類（35.75%），跌最多的是通訊設備（−33.61%）。')
assert.equal(cpiTenYearAnswer(tenYears(-1, 23.15, null, 4.2)), '2026-11 的物價比十年前低 1.00%。細項裡漲最多的是食物類（23.15%），漲最少的是通訊設備（4.20%）。')
assert.equal(cpiTenYearAnswer(tree), '')

// 外銷訂單的貨品別：跟總額同一個月，百萬美元換成億美元，金額大的在前；那個月還沒有的排最後
const goods = exportGoods([
  { productCode: 'a', productName: '紡織品', entries: [{ yearMonth: '2026-11', amountMillionUsd: 780.5, yoyChangePct: -1.2 }] },
  { productCode: 'b', productName: '資訊與通信產品', entries: [{ yearMonth: '2026-10', amountMillionUsd: 1 }, { yearMonth: '2026-11', amountMillionUsd: 61234.5, yoyChangePct: 130.1 }] },
  { productCode: 'c', productName: '其他', entries: [{ yearMonth: '2026-10', amountMillionUsd: 99 }] }
], '2026-11')
assert.deepEqual(goods.map(item => `${item.name} ${item.amount} ${item.yoyChangePct}`), ['資訊與通信產品 612.345 130.1', '紡織品 7.805 -1.2', '其他 null null'])

// 答句：一支序列不寫名字、兩支各寫；變動率照正負寫年增或年減，沒有就不寫；12 個月合計寫到哪個月為止；沒畫的序列不進答句
const orders = findMacroPage('export-orders')
const housing = findMacroPage('housing')
assert.equal(macroSectionAnswer(orders, { period: '2026-11', values: { amountMillionUsd: 1309.76, yoyChangePct: 79.42 } }), '2026-11 的外銷訂單：1,310 億美元，年增 79.42%。')
assert.equal(macroSectionAnswer(orders, { period: '1984-01', values: { amountMillionUsd: 24.1, yoyChangePct: null } }), '1984-01 的外銷訂單：24 億美元。')
assert.equal(macroSectionAnswer(orders.second, { period: '2026-11', values: { exportsMillionUsd: 927.3, exportsYoyChangePct: 44.8, importsMillionUsd: 768.4, importsYoyChangePct: -3 } }), '2026-11 的海關進出口：出口 927 億美元，年增 44.80%；進口 768 億美元，年減 3.00%。')
assert.equal(macroSectionAnswer(housing, { period: '2026-10', values: { buildingCount12m: 260693, buildingCount12mYoyChangePct: -3.22, buildingCount: 21919 } }), '到 2026-10 為止的 12 個月，買賣移轉 260,693 棟，比前一年同期少 3.22%。')
assert.equal(macroSectionAnswer(findMacroPage('purchasing-managers-index'), { period: '2026-11', values: { manufacturingPmi: 58.6, nonManufacturingNmi: 55.3 } }), '2026-11 的採購經理人指數：製造業 58.6、非製造業 55.3。')
assert.equal(macroSectionAnswer(findMacroPage('exchange-rate'), null), '目前沒有新台幣兌美元匯率的資料。')
console.log('PASS: macro series')
