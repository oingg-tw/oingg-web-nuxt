// 篩選狀態放進網址的編碼與解析（app/utils/screener-url.ts，2026-10-22）。網址是任何人都能改的輸入：格式不對的要略過，不能讓頁面拿去查
import assert from 'node:assert/strict'
import { decodeScreenerQuery, encodeScreenerQuery, sameFilters } from '../app/utils/screener-url.ts'
import { EX_DIVIDEND_MONTH_OPTIONS, amountInputScale, amountInputUnit, compareFieldValues, findScreenerOption, formatScreenerValue, isColumnOnly, wireFilters, wireValue } from '../app/utils/screener-value.ts'
import { perShareText } from '../app/utils/dividend-event.ts'
import { volumeLots } from '../app/utils/trading-flows-text.ts'
import { formatSignificantDigits, groupThousands, minusSign } from '../shared/utils/number-format.ts'

Object.assign(globalThis, { formatSignificantDigits, groupThousands, minusSign, perShareText, volumeLots }) // screener-value.ts 讀自動匯入

// 來回一趟不變
const state = {
  filters: [
    { field: 'roe.TTM', min: 15, max: null, exclude: false },
    { field: 'debtRatio.Q', min: null, max: 60, exclude: true },
    { field: 'peRatio.TTM', min: 5.5, max: 20, exclude: false },
    { field: 'fundType', min: null, max: null, exclude: false, values: ['股票型', '槓桿型／反向型'] },
    { field: 'exDividendMonths.EOD', min: null, max: null, exclude: false, values: ['7'] }
  ],
  columns: ['roe.TTM', 'debtRatio.Q', 'pbRatioRiverBand.5Y_1D'],
  sort: { field: 'roe.TTM', order: 'desc' }
}
const query = encodeScreenerQuery(state)
assert.deepEqual(query.f, ['roe.TTM:15~', '!debtRatio.Q:~60', 'peRatio.TTM:5.5~20', 'fundType:股票型,槓桿型／反向型', 'exDividendMonths.EOD:7'])
assert.equal(query.c, 'roe.TTM,debtRatio.Q,pbRatioRiverBand.5Y_1D')
assert.equal(query.sort, 'roe.TTM:desc')
assert.deepEqual(decodeScreenerQuery(query), state)

// 只有一個條件時網址給的是字串不是陣列
assert.deepEqual(decodeScreenerQuery({ f: 'roe.TTM:15~' })?.filters, [{ field: 'roe.TTM', min: 15, max: null, exclude: false }])

// 格式不對的整個略過，其他照收
const messy = decodeScreenerQuery({
  f: ['roe.TTM:abc~', 'roe.TTM:~', '1bad:1~2', 'x.Q:1~2~3', 'ok.Q:-3~', 'cat.EOD:,,', 'noColon', '<script>:1~'],
  c: 'roe.TTM,bad column,2x,ok.Q',
  sort: 'roe.TTM:up'
})
assert.deepEqual(messy, { filters: [{ field: 'ok.Q', min: -3, max: null, exclude: false }], columns: ['roe.TTM', 'ok.Q'], sort: null })

// 什麼都沒有（或全都不合格）回 null：頁面照平常開
assert.equal(decodeScreenerQuery({}), null)
assert.equal(decodeScreenerQuery({ f: 'bad', sort: 'x:sideways' }), null)
assert.equal(decodeScreenerQuery({ template: 'value' }), null)

// 上限：20 個條件、40 個欄位
const many = decodeScreenerQuery({ f: Array.from({ length: 25 }, (_, i) => `m${i}.Q:${i}~`), c: Array.from({ length: 50 }, (_, i) => `c${i}.Q`).join(',') })
assert.equal(many?.filters.length, 20)
assert.equal(many?.columns.length, 40)

// 同一組條件：順序、類別值的順序、數字或字串都不算
assert.ok(sameFilters(
  [{ field: 'a.Q', min: 1, max: null, exclude: false }, { field: 'm.EOD', min: null, max: null, exclude: false, values: [7, 6] }],
  [{ field: 'm.EOD', min: null, max: null, exclude: false, values: ['6', '7'] }, { field: 'a.Q', min: 1, max: null, exclude: false }]
))
assert.ok(!sameFilters([{ field: 'a.Q', min: 1, max: null, exclude: false }], [{ field: 'a.Q', min: 1, max: null, exclude: true }]))

// 類別選項兩個都認（2026-10-23，最新財報季別的相對選項）：存檔與網址裡舊的實際季別換成相對值，格子的實際季別顯示選項的名稱
const quarters = [{ value: 'latest', label: '26Q3', fiscalYear: 2026, fiscalQuarter: 3 }, { value: 'latest-1', label: '26Q2', fiscalYear: 2026, fiscalQuarter: 2 }, { value: 'older', label: '更早', fiscalYear: null, fiscalQuarter: null }]
assert.equal(findScreenerOption(quarters, '2026Q2')?.value, 'latest-1')
assert.equal(findScreenerOption(quarters, 'latest-1')?.value, 'latest-1')
assert.equal(findScreenerOption(quarters, 'older')?.label, '更早')
assert.equal(findScreenerOption(quarters, '2024Q1'), null)
assert.equal(formatScreenerValue('2026Q2', undefined, 'latestReportedQuarter.EOD', quarters), '26Q2')
assert.equal(formatScreenerValue('older', undefined, 'latestReportedQuarter.EOD', quarters), '更早')
// 由小到大照時間：更早 < 26Q2 < 26Q3（值是 latest、latest-1，照字串比的話 latest 最小，2026-11-14 使用者看到 26Q3 排在最上面）
assert.deepEqual(['latest', 'older', 'latest-1', '2026Q2'].sort((x, y) => compareFieldValues(x, y, quarters)), ['older', 'latest-1', '2026Q2', 'latest'])
assert.ok(compareFieldValues('b', 'a') > 0 && compareFieldValues(2, 10) < 0, '沒有季別選項的照舊：文字照字串、數字照大小')
// 日期型欄位（2026-12-09 下一次股利日期）：原樣顯示、照時間先後排、沒有值寫「－」，只能當欄位
assert.equal(formatScreenerValue('2026-12-15', undefined, 'nextDividendEventDate.EOD'), '2026-12-15')
assert.equal(formatScreenerValue(null, undefined, 'nextDividendEventDate.EOD'), '－')
// 下一次股利每股現金（2026-12-15）：2330 申報的是 7.00000137；除權那一次沒有現金，上游給 0
assert.equal(formatScreenerValue(7.00000137, '元', 'nextDividendCashPerShare.EOD'), '7')
assert.equal(formatScreenerValue(0, '元', 'nextDividendCashPerShare.EOD'), '－')
// 近一年現金股利（2026-12-16）：公司公告的原始小數位，格子最多四位；0 是真的 0，其他元的欄位照舊
assert.deepEqual([24.00003573, 13.12356282, 0, -3.18, 2285].map(value => formatScreenerValue(value, '元', 'liveDividendPerShare.EOD')), ['24', '13.1236', '0', '−3.18', '2,285'])
// 千元換成元再寫萬／億／兆（2026-12-13 國泰金的資產總額寫成「149.1億」，實際 14.91兆）；元的照原值
assert.equal(formatScreenerValue(14906745192, '千元', 'bankAssets.Q'), '14.91兆')
// 金額總數的條件用億填（設計待選的甲，2026-12-14）：千元的都是總額（÷1e5），元的只有列出來的總額（÷1e8）；每股的元、員工薪資的平均數不換
assert.equal(amountInputScale('bankAssets.Q', '千元'), 1e5)
assert.equal(amountInputScale('marketCap.EOD', '元'), 1e8)
assert.equal(amountInputScale('nonManagerialEmployeeSalaryTotal.FY', '元'), 1e8)
assert.equal(amountInputScale('aum.snapshot', '元'), 1e8)
assert.equal(amountInputScale('nonManagerialEmployeeSalaryMean.FY', '元'), null)
assert.equal(amountInputScale('eps.TTM', '元'), null)
assert.equal(amountInputScale('roe.TTM', '%'), null)
assert.equal(amountInputScale(null, '元'), null)
// 20 日均量：上游是股，用張填、寫成張；別的股數照舊
assert.equal(amountInputUnit(amountInputScale('volumeMa20.EOD', '股')), '張')
assert.equal(amountInputUnit(amountInputScale('marketCap.EOD', '元')), '億')
assert.equal(amountInputScale('outstandingCommonShares.EOD', '股'), null)
assert.equal(formatScreenerValue(34736000, '股', 'volumeMa20.EOD'), '34,736 張')
assert.equal(formatScreenerValue(2600, '股', 'volumeMa20.EOD'), '2.6 張')
assert.equal(formatScreenerValue(2.572, '%', 'turnoverRateMa20.EOD'), '2.57%')
assert.equal(formatScreenerValue(5000, '千元', 'bankAssets.Q'), '500萬')
assert.equal(formatScreenerValue(14906745192, '元', 'marketCap.Q'), '149.1億')
assert.deepEqual(['2027-01-05', '2026-12-15', '2026-11-30'].sort(compareFieldValues), ['2026-11-30', '2026-12-15', '2027-01-05'])
assert.ok(isColumnOnly({ kind: 'date' }) && isColumnOnly({ columnOnly: true }) && !isColumnOnly({ kind: 'numeric' }) && !isColumnOnly({ kind: 'categorical' }), '日期型與 columnOnly 不能當條件')
assert.ok(isColumnOnly({ key: 'nextDividendEventKind', kind: 'categorical' }) && isColumnOnly({ key: 'nextDividendCashPerShare' }), '下一次股利的種類、每股現金第一版也只當欄位')
assert.equal(findScreenerOption([{ value: 3, label: '中軌' }], '3')?.label, '中軌') // 河道位置：值是數字、網址與存檔裡是字串

// 送給業務中台時照型別送（wireValue）：勾選框裡的 "true"／"false" 換回布林；其他照原樣，代碼（類股 "24"、季別）不轉
assert.equal(wireValue('true'), true)
assert.equal(wireValue('false'), false)
assert.equal(wireValue(7), 7)
assert.equal(wireValue('24'), '24')
assert.equal(wireValue('latest-1'), 'latest-1')
// 特別股的除權息月份選項跟普通股、ETF 的型錄一樣是整數：網址與存檔裡的「7」對到選項就是 7，送出去也是 7
assert.equal(findScreenerOption(EX_DIVIDEND_MONTH_OPTIONS, '7')?.value, 7)
assert.deepEqual(wireFilters([{ field: 'exDividendMonths', values: [1, 7] }, { field: 'isActive', values: ['true'] }, { field: 'roe.TTM', min: 15, max: null }]), [{ field: 'exDividendMonths', values: [1, 7] }, { field: 'isActive', values: [true] }, { field: 'roe.TTM', min: 15, max: null }])

console.log('PASS: screener url')
