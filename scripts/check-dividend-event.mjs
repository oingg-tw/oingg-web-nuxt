// 配息月曆的日期（app/utils/dividend-event.ts）：手機週檢視的那一週、週末判斷、日期標籤
// Run: node scripts/check-dividend-event.mjs
import assert from 'node:assert/strict'
import { addDays, dayInYear, dividendAmount, dividendPeriodLabel, hasWeekendDate, monthDay, payLines, perShareText, sharesPerLotText, shortDayLabel, tradingWeekOf } from '../app/utils/dividend-event.ts'
import { fillDayText, fillSummary } from '../app/utils/dividend-fill.ts'

const week = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']
// 平日是當週；週六、週日打開時是下一週
for (const day of week) assert.deepEqual(tradingWeekOf(day), week, day)
assert.deepEqual(tradingWeekOf('2026-11-08'), week, '週日')
assert.deepEqual(tradingWeekOf('2026-11-07'), week, '週六')
// 跨月、跨年
assert.deepEqual(tradingWeekOf('2026-12-02'), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
assert.deepEqual(tradingWeekOf('2026-12-31'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'])

assert.equal(addDays('2026-11-09', -7), '2026-11-02')
assert.equal(addDays('2028-02-28', 1), '2028-02-29')
assert.equal(monthDay('2026-01-05'), '1/5')
assert.equal(shortDayLabel('2026-11-08'), '11/8（日）')
assert.equal(shortDayLabel('2026-01-05'), '1/5（一）')

// 2024-02-17 是補班的週六（發放日真的有）
assert.ok(hasWeekendDate(['2026-11-09', '2024-02-17']))
assert.ok(!hasWeekendDate(week))

// 股利期間（董事會已通過的股利，2026-11-24）：年度、季、半年，其他照起訖
assert.equal(dividendPeriodLabel(2025, '2025-01-01', '2025-12-31'), '2025 年度')
assert.equal(dividendPeriodLabel(2026, '2026-04-01', '2026-06-30'), '2026 年第 2 季')
assert.equal(dividendPeriodLabel(2026, '2026-10-01', '2026-12-31'), '2026 年第 4 季')
assert.equal(dividendPeriodLabel(2026, '2026-07-01', '2026-12-31'), '2026 年下半年')
assert.equal(dividendPeriodLabel(2026, '2026-02-01', '2026-03-31'), '2026-02-01～2026-03-31')
assert.equal(dividendPeriodLabel(2026, null, null), '2026 年度')

// 一天的彈窗（方案 B，2026-11-24）的格子：金額去掉浮點雜訊、0 與沒有值是「－」；日期同年不寫年
assert.equal(perShareText(7.00000137), '7')
assert.equal(perShareText(4.11119542), '4.1112')
assert.equal(perShareText(0.05995515, 6), '0.059955')
assert.equal(perShareText(0), '－', '除權列的現金 0 不是配了 0 元')
assert.equal(perShareText(null), '－')
// 個股頁的每股股利（2026-12-16）：公司公告的小數位最多寫四位、至少兩位；沒有配的年度是 0.00
assert.deepEqual([7.00000137, 13.12356282, 1.1982, 4.125, 17.1, 24, 0.05, 0].map(dividendAmount), ['7.00', '13.1236', '1.1982', '4.125', '17.10', '24.00', '0.05', '0.00'])
assert.equal(dayInYear('2026-12-01', '2026'), '12/1')
assert.equal(dayInYear('2027-01-20', '2026'), '2027/1/20')
assert.equal(dayInYear(null, '2026'), '－')
assert.deepEqual(payLines({ paymentDate: '2026-08-26', stockDividendDistributionDate: '2026-09-09' }, '2026'), ['8/26', '配股 9/9'])
assert.deepEqual(payLines({ paymentDate: null, stockDividendDistributionDate: '2026-09-09' }, '2026'), ['配股 9/9'], '只配股的列沒有標籤說它只配股（2026-12-03）')
assert.deepEqual(payLines({ paymentDate: '2026-12-01' }, '2026'), ['12/1'])
assert.deepEqual(payLines({ paymentDate: '2026-09-11', stockDividendDistributionDate: '2026-09-11' }, '2026'), ['9/11'], '同一天發現金和配股寫一次')
assert.deepEqual(payLines({ paymentDate: null }, '2026'), ['－'])
// 配股每張（1,000 股）幾股，兩位小數；上游浮點數帶雜訊（6958 是 0.050249197、合庫金 0.025 乘出來是 25.000000000000004）
assert.equal(sharesPerLotText(0.025), '25')
assert.equal(sharesPerLotText(0.131), '131')
assert.equal(sharesPerLotText(0.050249197), '50.25')

// 填息頁的答句（2026-12-16，一段最多 80 字）：最快最慢、只有一種天數、當天就回到、一次都沒回到、都不能比對
const fills = (...days) => days.map(day => ({ unavailableReason: day === 'x' ? 'price-break' : null, filledDate: day === null ? null : '2026-01-02', tradingDays: day }))
assert.equal(fillSummary(fills(1, 425, 12, null, 'x')), '可比對的 4 次現金配息裡，3 次的股價回到了除息前的收盤價，最快當天、最慢 425 個交易日；另外 1 次還沒回到。')
assert.equal(fillSummary(fills(3, 9), '配息'), '可比對的 2 次配息裡，2 次的股價回到了除息前的收盤價，最快 3 個交易日、最慢 9 個交易日。')
assert.equal(fillSummary(fills(5)), '可比對的 1 次現金配息裡，1 次的股價回到了除息前的收盤價，經過 5 個交易日。')
assert.equal(fillSummary(fills(1)), '可比對的 1 次現金配息裡，1 次的股價回到了除息前的收盤價，就在除息當天。')
assert.equal(fillSummary(fills(null, null)), '可比對的 2 次現金配息，股價都還沒回到除息前的收盤價。')
assert.equal(fillSummary(fills('x')), null)
// 除息日當天就回到算 1 天，同數據中台的填權息天數（2026-12-21）
assert.equal(fillDayText({ unavailableReason: null, filledDate: '2026-07-09', tradingDays: 1 }), '除息當日')
assert.equal(fillDayText({ unavailableReason: null, filledDate: '2026-07-27', tradingDays: 12 }), '12 個交易日')
console.log('PASS: dividend calendar dates')
