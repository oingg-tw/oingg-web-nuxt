// 信用交易與三大法人：每天併成每月（shared/utils/trading-flows.ts）與答句（app/utils/trading-flows-text.ts）
// Run: node scripts/check-trading-flows.mjs
import assert from 'node:assert/strict'
import { groupThousands } from '../shared/utils/number-format.ts'
import { VOLUME_AVERAGE_DAYS, averageLots60, dailyRowsBack, institutionalMonths, liveSuspensions, marginMonths, monthCloses } from '../shared/utils/trading-flows.ts'
import { monthDay } from '../app/utils/dividend-event.ts'

Object.assign(globalThis, { VOLUME_AVERAGE_DAYS, groupThousands, liveSuspensions, monthDay })
const { institutionalAnswer, marginAnswer, marginStatusText, marginTradesAnswer, netBuyText, sblLimitAnswer, shortAnswer, signedLots, suspensionNoticeText, volumeAnswer, volumeNumber } = await import('../app/utils/trading-flows-text.ts')

// 每月一列是月底那一天；順序亂的也照日期排
const day = (tradeDate, marginBalanceLots, marginUtilizationRate) => ({ tradeDate, marginBalanceLots, marginLimitLots: 100000, marginUtilizationRate, shortBalanceLots: 50, shortToMarginRatio: 0.17, sblShortBalanceLots: null, sblShortAvailableLots: null })
const months = marginMonths([day('2026-11-23', 30970, 0.48), day('2026-10-31', 28000, 0.43), day('2026-10-02', 25000, 0.39), day('2026-11-03', 29000, 0.45)])
assert.deepEqual(months.map(month => `${month.month} ${month.tradeDate} ${month.marginBalanceLots}`), ['2026-10 2026-10-31 28000', '2026-11 2026-11-23 30970'])

const ok = { latest: { tradeDate: '2026-11-23', isMarginSuspended: false, isShortSuspended: false } }
assert.equal(marginAnswer(months.at(-1), ok, '台積電'), '2026-11-23 融資餘額 30,970 張，融資使用率 0.48%。')
assert.equal(shortAnswer(months.at(-1), '台積電'), '2026-11-23 融券餘額 50 張，券資比 0.17%。')
// 不在名單上（興櫃、或被取消信用交易）；暫停融券
assert.equal(marginAnswer(undefined, { latest: null }, '甲'), '甲目前不能信用交易（不在融資融券的名單上）。')
assert.equal(marginStatusText({ latest: { ...ok.latest, isShortSuspended: true } }, '甲'), '甲目前暫停融券（2026-11-23）。')
assert.equal(marginAnswer({ ...months.at(-1), marginUtilizationRate: null }, { latest: { ...ok.latest, isMarginSuspended: true, isShortSuspended: true } }, '甲'), '2026-11-23 融資餘額 30,970 張。甲目前暫停融資與融券（2026-11-23）。')

// 借券賣出上限：寫那一天的日期；張四捨五入，不到 1 張不寫成 0 張（0 是不能借券賣出）；沒有上限（收集之前、業務中台還沒轉發）不答
const capped = cap => ({ ...months.at(-1), sblShortAvailableLots: cap })
assert.equal(sblLimitAnswer(capped(428.771)), '2026-11-23 借券賣出的上限是 429 張。')
assert.equal(sblLimitAnswer(capped(1146.2)), '2026-11-23 借券賣出的上限是 1,146 張。')
assert.equal(sblLimitAnswer(capped(0.6)), '2026-11-23 借券賣出的上限不到 1 張。')
assert.equal(sblLimitAnswer(capped(0)), '2026-11-23 借券賣出的上限是 0 張。')
assert.equal(sblLimitAnswer(capped(null)), '')
assert.equal(sblLimitAnswer({ ...months.at(-1), sblShortAvailableLots: undefined }), '')
assert.equal(sblLimitAnswer(undefined), '')

// 停資停券預告（數據中台 2026-11-28 給的三個例子）：是預告不是實際狀態，沒有預告什麼都不寫
const notice = (suspensionType, startDate, endDate, reason = null, lastSeenDate = '2026-11-27') => ({ suspensionType, reason, startDate, endDate, lastSeenDate })
const preview = (suspensions, today = '2026-11-28') => suspensionNoticeText({ suspensions, suspensionsAsOf: '2026-11-27' }, today)
// 6141：減資停資停券各一列、沒寫迄日、還在最新一份預告表上 → 併成一段，帶年份
assert.equal(preview([notice('margin', '2026-12-04', null, '減資'), notice('short', '2026-12-04', null, '減資')]), '交易所預告 2026/12/4 起暫停融資與融券（減資）。')
// 1516：同樣沒寫迄日，但最後出現在 10-12、早就不在預告表上 → 不寫
assert.equal(preview([notice('margin', '2026-09-28', null, '減資', '2026-10-12'), notice('short', '2026-09-28', null, '減資', '2026-10-12')]), '')
// 6488（上櫃）：只停券、沒有原因 → 不加括號
assert.equal(preview([notice('short', '2026-12-22', '2026-12-28')]), '交易所預告 12/22～12/28 暫停融券。')
// 迄日當天還算，隔天就不寫；有迄日的不看還在不在預告表上（開始之後交易所可能就不再列）
const agm = [notice('short', '2026-11-20', '2026-11-28', '股東常會', '2026-11-19')]
assert.equal(preview(agm), '交易所預告 11/20～11/28 暫停融券（股東常會）。')
assert.equal(preview(agm, '2026-11-29'), '')
// 同一段兩個原因併在一起、重複的原因只寫一次；好幾段照起日排；只有一天不寫「～」；跨年兩端都帶年份
assert.equal(
  preview([notice('short', '2026-12-28', '2027-01-04', '除息'), notice('short', '2026-12-10', '2026-12-10', '股東臨時會'), notice('short', '2026-12-01', '2026-12-05', '分配收益'), notice('short', '2026-12-01', '2026-12-05', '受益人大會 '), notice('short', '2026-12-01', '2026-12-05', '分配收益')]),
  '交易所預告 12/1～12/5 暫停融券（分配收益、受益人大會）；12/10 暫停融券（股東臨時會）；2026/12/28～2027/1/4 暫停融券（除息）。'
)
// 先賣後買的當沖：起訖不同各寫一段，相同就併在一起（1707 的除息，2026-12-23 的真資料）
assert.equal(
  preview([notice('day_trade_sell_first', '2026-12-24', '2026-12-31', '除息'), notice('short', '2026-12-23', '2026-12-29', '除息')], '2026-12-23'),
  '交易所預告 12/23～12/29 暫停融券（除息）；12/24～12/31 暫停先賣後買的當沖（除息）。'
)
assert.equal(preview([notice('day_trade_sell_first', '2026-12-24', '2026-12-31'), notice('short', '2026-12-24', '2026-12-31')]), '交易所預告 12/24～12/31 暫停融券與先賣後買的當沖。')
// 上櫃還沒開始的當沖沒有迄日：看自己那張表的日期，不看停券那張的；已經不在自己那張表上的不寫
const openEnded = { ...notice('day_trade_sell_first', '2026-12-28', null, '除息', '2026-11-28'), listAsOf: '2026-11-28' }
assert.equal(preview([openEnded]), '交易所預告 2026/12/28 起暫停先賣後買的當沖（除息）。')
assert.equal(preview([{ ...openEnded, lastSeenDate: '2026-11-27' }]), '')
// 不認得的種類不寫；業務中台還沒轉發、快取裡的舊資料沒有這兩個鍵也不壞
assert.equal(preview([notice('other', '2026-12-01', '2026-12-05', '減資')]), '')
assert.equal(suspensionNoticeText({}, '2026-11-28'), '')
// 伺服器先篩：拿最新一份預告表的日期當「今天」，結束在那之前的、不在表上的都不留
assert.deepEqual(liveSuspensions([notice('short', '2026-11-01', '2026-11-26'), notice('short', '2026-11-20', '2026-11-27'), notice('margin', '2026-09-28', null, '減資', '2026-10-12'), notice('margin', '2026-12-04', null)], '2026-11-27', '2026-11-27').map(item => item.startDate), ['2026-11-20', '2026-12-04'])

// 三大法人：每月加總，整個月沒有值是 null；張四捨五入、負數寫賣超
const trade = (tradeDate, foreign, trust, dealer) => ({ tradeDate, foreignNetBuyLots: foreign, investmentTrustNetBuyLots: trust, dealerNetBuyLots: dealer, totalNetBuyLots: foreign === null ? null : foreign + trust + dealer })
const flows = institutionalMonths([trade('2026-11-23', 371.137, -324.4, -959.867), trade('2026-11-20', 0.1, 0.2, null), trade('2026-10-30', null, 1, 2)])
assert.deepEqual(flows.map(month => [month.month, month.foreignNetBuyLots, month.investmentTrustNetBuyLots, month.dealerNetBuyLots]), [['2026-10', null, 1, 2], ['2026-11', 371.237, -324.2, -959.867]])
assert.equal(institutionalAnswer(trade('2026-11-23', 371.137, -324.4, -959.867), '凌通'), '2026-11-23 三大法人合計賣超 913 張：外資買超 371 張、投信賣超 324 張、自營商賣超 960 張。')
assert.equal(netBuyText(0.4), '買賣相抵')
assert.equal(netBuyText(null), '沒有資料')
assert.equal(netBuyText(-1234.5), '賣超 1,235 張')
assert.equal(institutionalAnswer(undefined, '凌通'), '目前沒有凌通的三大法人買賣超資料。')
const trades = { ...day('2026-12-22', 27968, 0.43), marginBuyLots: 781, marginSellLots: 188, shortSellLots: 0, shortBuyLots: 2 }
assert.equal(marginTradesAnswer(trades), '2026-12-22 融資買進 781 張、賣出 188 張；融券賣出 0 張、買進 2 張。')
assert.equal(marginTradesAnswer({ ...trades, shortBuyLots: null }), '2026-12-22 融資買進 781 張、賣出 188 張。')
// 上游還沒給這幾欄：不寫，那一段也不畫
assert.equal(marginTradesAnswer(day('2026-12-22', 27968, 0.43)), '')
// 每日行情往回 10 年：還在交易的讀一次；離開市場的從最後交易日往回算（建興電 2013 年下市，從今天算整頁是空的）
const rowsBack = async (days) => {
  const queries = []
  const read = async (query) => { queries.push(query); return 'limit' in query ? days.slice(-query.limit) : days.filter(item => item.tradeDate >= query.from) }
  const rows = await dailyRowsBack(read, end => `${end.getUTCFullYear() - 10}-01-01`, new Date('2026-12-24'))
  return [rows.map(item => item.tradeDate).join(), queries.length]
}
const dates = (...list) => list.map(tradeDate => ({ tradeDate }))
assert.deepEqual(await rowsBack(dates('2015-12-31', '2016-01-04', '2026-12-23')), ['2016-01-04,2026-12-23', 1])
assert.deepEqual(await rowsBack(dates('2004-11-05', '2013-07-11')), ['2004-11-05,2013-07-11', 3])
assert.deepEqual(await rowsBack(dates('2004-02-11', '2008-01-02', '2018-04-17')), ['2008-01-02,2018-04-17', 2])
assert.deepEqual(await rowsBack([]), ['', 2])
assert.equal(signedLots(-959.867), '−960')
assert.equal(signedLots(371.137), '+371')
assert.equal(signedLots(-0.4), '0')
assert.equal(signedLots(null), '－')

// 成交量：平均是最新一天之前的 60 個交易日、不含最新一天自己；量還沒到（null）的那天不算；不滿 60 天沒有平均、只寫張數
const volumeDays = Array.from({ length: 61 }, (_, index) => ({ tradeDate: `2026-${String(Math.floor(index / 28) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}`, close: 10, volume: index === 60 ? 600_000 : 1_000_000 }))
// 每個月留最後一個有還原收盤的交易日
assert.deepEqual([...monthCloses([{ tradeDate: '2026-02-26', adjustedClose: 12 }, { tradeDate: '2026-01-30', adjustedClose: 11 }, { tradeDate: '2026-02-03', adjustedClose: 10 }, { tradeDate: '2026-02-27', adjustedClose: null }])], [['2026-01', 11], ['2026-02', 12]])
assert.equal(averageLots60(volumeDays), 1000)
assert.equal(averageLots60([...volumeDays, { tradeDate: '2026-12-31', close: 10, volume: null }]), 1000)
assert.equal(averageLots60(volumeDays.slice(1)), null)
const volumePage = { recent: [{ tradeDate: '2026-12-31', close: 10, volume: null }, volumeDays.at(-1)], averageLots60: 1000 }
assert.equal(volumeAnswer(volumePage, '甲'), '2026-03-05 成交 600 張，是前 60 個交易日平均（1,000 張）的 0.6 倍。')
assert.equal(volumeAnswer({ ...volumePage, averageLots60: null }, '甲'), '2026-03-05 成交 600 張。')
assert.equal(volumeAnswer({ recent: [], averageLots60: null }, '甲'), '目前沒有甲的成交量資料。')
assert.deepEqual([null, 0, 0.04, 3.25, 9.96, 23705.4].map(volumeNumber), ['－', '0', '不到 0.1', '3.3', '10.0', '23,705'])
console.log('PASS: trading flows')
