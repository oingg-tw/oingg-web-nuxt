// 組成段挑期別的規則：現有成分加起來等於母項才畫，缺的那幾項才寫成 0。檔尾是組成圖的小項併進「其他」（foldSmallLayers）。
// 數字全部來自 GET /stocks/{code}/metrics-history 的實測（2026-09-28，TTM，每股營業費用的四個成分）。
// 跑：node scripts/check-metric-composition.mjs
import assert from 'node:assert/strict'
// shared/utils/metric-composition.ts 沒有 import，Node 直接剝型別載入（2026-10-08，取代原本用正規表達式剝型別註記的做法）
import { COMPOSITION_TOLERANCE, compositionRow, compositionTableColumns, foldSmallLayers, metricComposition, SMALL_LAYER_SHARE, undetailedTotals } from '../shared/utils/metric-composition.ts'

assert.equal(COMPOSITION_TOLERANCE, 0.03, '容差是 5 × 0.005 的進位預算，改動要連同註解一起想清楚')

// 2330 2026Q2：四項齊全（預期信用減損是真的 0）。
assert.deepEqual(
  compositionRow({ parent: 14.23, parts: [0.69, 3.15, 10.4, 0] }),
  { parent: 14.23, parts: [0.69, 3.15, 10.4, 0] }
)

// 2330 2021Q3：預期信用減損 null（insufficient_history），另外三項 4.72＋1.14＋0.29 ＝ 6.15，母項 6.16，
// 差 0.01 在容差內 → 缺的那一項在這一期就是 0。這一條就是那 16 期從「不畫」變成「畫」的全部理由。
assert.deepEqual(
  compositionRow({ parent: 6.16, parts: [4.72, 1.14, 0.29, null] }),
  { parent: 6.16, parts: [4.72, 1.14, 0.29, 0] }
)

// 1101 的四期加不起來（實測最大差 0.10 > 0.03）→ 整期不畫。前端不用「母項 − 其他成分」去湊，
// 那樣恆等式永遠成立，圖上看不出哪一段是推算的。
assert.equal(compositionRow({ parent: 2.12, parts: [1.77, 0.21, 0.04, null] }), null)

// 2882 這類金融業：成分全 null → 不畫。**不是**把四項都當 0 畫出一根空柱子。
assert.equal(compositionRow({ parent: 3.5, parts: [null, null, null, null] }), null)

// 母項自己沒有值 → 不畫，即使成分有值。
assert.equal(compositionRow({ parent: null, parts: [1, 2, 3, null] }), null)

// 容差是雙向的，而且剛好在邊界上要通過（0.03 是「各項進位加起來」的上限，不是「超過就錯」的下限）。
assert.ok(compositionRow({ parent: 10, parts: [5, 4.97, null, null] }), '差 0.03 應該通過')
assert.equal(compositionRow({ parent: 10, parts: [5, 4.96, null, null] }), null, '差 0.04 應該擋掉')

// 只揭露合計的那一組（undetailedTotals，2026-12-15）。2330 2016Q4 近四季的業外損益：其他收入有明細，其他利益及損失只有合計 0.05。
// 沒有合計時差 0.06、整期未拆解；合計放在其餘那一項就對得起來（0.24＋0.01＋0.05＋0.13−0.13＝0.30，母項 0.31）
const cell = value => ({ value })
const tsmc2016 = { interest: cell(0.24), dividend: cell(0), otherRest: cell(0.01), fx: cell(null), gainsRest: cell(null), associates: cell(0.13), finance: cell(-0.13), other: cell(0.01), gains: cell(0.05) }
const totals = { otherRest: 'other', gainsRest: 'gains' }
const tsmcParts = read => ['interest', 'dividend', 'otherRest', 'fx', 'gainsRest', 'associates', 'finance'].map(code => tsmc2016[read[code] ?? code].value)
assert.deepEqual(undetailedTotals(tsmc2016, totals), { gainsRest: 'gains' }, '其他收入有明細，不換成合計')
assert.equal(compositionRow({ parent: 0.31, parts: tsmcParts({}) }), null)
assert.deepEqual(compositionRow({ parent: 0.31, parts: tsmcParts(undetailedTotals(tsmc2016, totals)) })?.parts, [0.24, 0, 0.01, 0, 0.05, 0.13, -0.13])
assert.deepEqual(undetailedTotals({ ...tsmc2016, gains: null }, totals), {}, '合計也沒有值就不換')
assert.deepEqual(undetailedTotals(tsmc2016), {}, '沒有登記合計的指標照舊')

// ---- 小項併進「其他」（foldSmallLayers）----
assert.equal(SMALL_LAYER_SHARE, 0.02, '門檻是量過畫面才訂的，改動要重量（見 metric-composition.ts）')
const ASSET_OTHERS = { 存貨: '其他流動資產', 流動金融資產: '其他流動資產' }
// 7767 2025Q4～2026Q3 的流動資產（占比換成一百的數字）：流動金融資產每一期都不到 2%，併進其他流動資產，名字寫出含了誰，合計不變
const folded = foldSmallLayers([
  { name: '存貨', values: [23.24, 40.78, 26.48, 43.67] },
  { name: '其他流動資產', values: [21.17, 16.68, 12.18, 17.23] },
  { name: '流動金融資產', values: [0.67, 0.22, 0.62, 0] },
  { name: '應收票據及帳款', values: [54.92, 42.32, 60.72, 39.1] }
], ASSET_OTHERS)
assert.deepEqual(folded.map(layer => layer.name), ['存貨', '其他流動資產（含流動金融資產）', '應收票據及帳款'])
// 提示框只寫「其他流動資產」（2026-12-06），圖例照寫含了誰；沒併的層沒有短名稱
assert.deepEqual(folded.map(layer => layer.shortName), [undefined, '其他流動資產', undefined])
assert.deepEqual(folded[1].values.map(value => Math.round(value * 100) / 100), [21.84, 16.9, 12.8, 17.23])
// 有一期到 2% 就照畫（那一期看得到）
assert.equal(foldSmallLayers([{ name: '存貨', values: [97.5, 98.5] }, { name: '流動金融資產', values: [2, 1] }, { name: '其他流動資產', values: [0.5, 0.5] }], ASSET_OTHERS).length, 3)
// 負的層跟負的層比：資本支出 1 對支出合計 100 是 1%，併進其他投資活動；營業活動沒有可以併的「其他」，照畫
const flow = foldSmallLayers([
  { name: '營業活動', values: [100] },
  { name: '資本支出', values: [-1] },
  { name: '其他投資活動', values: [-60] },
  { name: '償還債務', values: [-39] }
], { 資本支出: '其他投資活動', 償還債務: '其他籌資活動' })
assert.deepEqual(flow.map(layer => [layer.name, layer.values[0]]), [['營業活動', 100], ['其他投資活動（含資本支出）', -61], ['償還債務', -39]])
// 沒有值的期別（null，應收帳款帳齡沒有逾期占比的那幾季）留著 null、大小照 0 判斷；全是 null 的層不畫
const gaps = foldSmallLayers([{ name: '存貨', values: [null, 99] }, { name: '流動金融資產', values: [null, 1] }, { name: '其他流動資產', values: [null, 0] }, { name: '合約資產', values: [null, null] }], ASSET_OTHERS)
assert.deepEqual(gaps.map(layer => [layer.name, layer.values]), [['存貨', [null, 99]], ['其他流動資產（含流動金融資產）', [null, 1]]])
// 全是 0 的層不畫；指定的「其他」不在圖上就照畫
assert.deepEqual(foldSmallLayers([{ name: '存貨', values: [99, 99] }, { name: '流動金融資產', values: [1, 1] }, { name: '合約資產', values: [0, 0] }], ASSET_OTHERS).map(layer => layer.name), ['存貨', '流動金融資產'])

// 層數比顏色多：從占比最小的開始併進同組的其他，併到剛好（2026-12-15，1504 的業外損益組成 11 層配 8 個顏色）。不能併的照畫
const many = [
  { name: '利息', values: [40, 40] }, { name: '股利', values: [30, 10] }, { name: '租金', values: [5, 5] }, { name: '其他收入其餘', values: [10, 10] },
  { name: '匯兌', values: [12, 4] }, { name: '處分', values: [3, 6] }, { name: '其他利益其餘', values: [-10, -20] }, { name: '財務成本', values: [-30, -30] }
]
const MANY_OTHERS = { 股利: '其他收入其餘', 租金: '其他收入其餘', 匯兌: '其他利益其餘', 處分: '其他利益其餘' }
assert.deepEqual(foldSmallLayers(many, MANY_OTHERS).length, 8, '沒有上限就只併看不見的')
assert.deepEqual(foldSmallLayers(many, MANY_OTHERS, 6).map(layer => layer.name), ['利息', '股利', '其他收入其餘（含租金）', '匯兌', '其他利益其餘（含處分）', '財務成本'])
assert.deepEqual(foldSmallLayers(many, MANY_OTHERS, 6).map(layer => layer.values[1]), [40, 10, 15, 4, -14, -30], '合計不變')
assert.equal(foldSmallLayers(many, MANY_OTHERS, 2).length, 4, '能併的都併了，其餘的照畫')
assert.equal(foldSmallLayers(many, MANY_OTHERS, 8).length, 8, '剛好就不併')

// 一頁的組成畫不畫得成（metricComposition，2026-11-28）。數字是 GET /stocks/{code}/metrics-history 的實測（近四季，每股營業費用與推銷、管理、研發、減損）
const opexCodes = ['selling', 'admin', 'rd', 'ecl']
const opexEntry = (total, parts) => ({ values: { total: total === null ? null : { value: total }, ...Object.fromEntries(opexCodes.map((code, i) => [code, { value: parts[i] }])) } })
const none = [null, null, null, null]
// 2615 萬海：2025Q1～Q3 只申報合計，2025Q4 起全部是管理費用。原本要兩個成分以上才畫，那一頁是空白的；現在一個成分也畫
const wanHai = metricComposition([opexEntry(2.74, none), opexEntry(2.69, none), opexEntry(2.42, none), opexEntry(2.46, [0, 2.46, 0, 0]), opexEntry(2.5, [0, 2.5, 0, 0]), opexEntry(2.69, [0, 2.69, 0, 0]), opexEntry(2.79, [0, 2.79, 0, 0])], 'total', opexCodes)
assert.equal(wanHai.usable, true)
assert.deepEqual(wanHai.shown, [1], '只有管理費用有東西，每一期都 0 的不列')
assert.equal(wanHai.rows.length, 4)
assert.equal(wanHai.unsplit.length, 3, '合計有值、拆不開的三期畫成未拆解')
// 有東西的成分照最新一期由大到小排（2330 2026Q2：研發 10.4、管理 3.15、推銷 0.69；減損每一期都 0 不列），圖、表、答句、描述同一個順序
assert.deepEqual(metricComposition([opexEntry(13.9, [0.7, 3.1, 10.1, 0]), opexEntry(14.24, [0.69, 3.15, 10.4, 0])], 'total', opexCodes).shown, [2, 1, 0])
// 2618 長榮航：每一期都只申報合計 → 畫不成；合計自己沒有值的期別不算未拆解
const evaAir = metricComposition([opexEntry(1.2, none), opexEntry(1.3, none), opexEntry(null, none)], 'total', opexCodes)
assert.equal(evaAir.usable, false)
assert.equal(evaAir.unsplit.length, 2)
// 拆得開的只有一期、或每一項都是 0（沒配息也沒買回的股東總回饋率）：畫不成
assert.equal(metricComposition([opexEntry(2.46, [0, 2.46, 0, 0]), opexEntry(2.5, none)], 'total', opexCodes).usable, false)
const zero = metricComposition([opexEntry(0, [0, 0, 0, 0]), opexEntry(0, [0, 0, 0, 0])], 'total', opexCodes)
assert.equal(zero.usable, false)
assert.equal(zero.rows.length, 2)
// 要變號的成分（業外損益組成的財務成本是正數、是支出）
assert.deepEqual(metricComposition([opexEntry(1, [3, 2, 0, 0]), opexEntry(2, [5, 3, 0, 0])], 'total', opexCodes, ['admin']).rows.map(row => row.parts), [[3, -2, 0, 0], [5, -3, 0, 0]])

// 歷年表的成分欄（partsOnPage，2026-12-08）：兩項以上有數字才加欄、照最新一期由大到小；拆不開的期別不在 partsByPeriod 裡（格子寫「－」）
const period = (year, quarter, total, parts) => ({ fiscalYear: year, fiscalQuarter: quarter, ...opexEntry(total, parts) })
const tsmcTable = compositionTableColumns([period(2026, 1, 13.9, [0.7, 3.1, 10.1, 0]), period(2026, 2, 14.24, [0.69, 3.15, 10.4, 0]), period(2026, 3, 9.9, [1, 1, 1, null])], 'total', opexCodes)
assert.deepEqual(tsmcTable.columns, [2, 1, 0])
assert.deepEqual(tsmcTable.partsByPeriod.get('2026-2'), [0.69, 3.15, 10.4, 0])
assert.equal(tsmcTable.partsByPeriod.has('2026-3'), false)
// 只有一項有數字（沒買回庫藏股的股東總回饋率、萬海的營業費用全是管理費用）：那一欄跟合計一樣，不加
assert.deepEqual(compositionTableColumns([period(2024, null, 2.19, [2.19, 0, 0, 0]), period(2025, null, 1.42, [1.42, 0, 0, 0])], 'total', opexCodes).columns, [])
// 台泥的股東總回饋率：現金股利 3.45＋買回 0.52＝3.97 → 兩欄，現金股利在前
assert.deepEqual(compositionTableColumns([period(2024, null, 3.15, [3.15, 0, 0, 0]), period(2025, null, 3.97, [3.45, 0.52, 0, 0])], 'total', opexCodes).columns, [0, 1])

console.log('metric composition rows and small layers: ok')
