// 配息月曆的日期（app/utils/dividend-event.ts）：手機週檢視的那一週、週末判斷、日期標籤
// Run: node scripts/check-dividend-event.mjs
import assert from 'node:assert/strict'
import { addDays, dayInYear, dividendPeriodLabel, hasWeekendDate, monthDay, payLines, perShareText, sharesPerLotText, shortDayLabel, tradingWeekOf } from '../app/utils/dividend-event.ts'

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
console.log('PASS: dividend calendar dates')
