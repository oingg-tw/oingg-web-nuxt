// app/utils/holdings-digest.ts：今日摘要把業務中台 GET /holdings/digest 的每一塊寫成畫面的字（2026-11-30）。2026-12-04 起事件是一種一段
//（SharedEventList，使用者選設計第 20 版的方案二）：每一段的小標、每一列右邊的時間或數字、自己一行的主旨或說明、月營收的兩個數字。
// Run: node scripts/check-holdings-digest.mjs
import assert from 'node:assert/strict'
import { groupThousands } from '../shared/utils/number-format.ts'
import { withExType } from '../shared/utils/business-shapes.ts'
import { EX_TYPE_LABELS, monthDay, shortDayLabel } from '../app/utils/dividend-event.ts'
import { RIVER_ZONE_NAMES } from '../app/utils/river-zone.ts'
import { periodText, priceText, ratioText } from '../app/utils/capital-increases.ts'
import { formatMoney } from '../shared/utils/number-format.ts'
import { securityPath } from '../shared/utils/hub-slugs.ts'
import { negativeEventLabel, taipeiMinute } from '../app/utils/stock-news.ts'
import { lotsText, sharesOf, transferMethodText } from '../app/utils/insider-transfers.ts'
import {
  announcementSection, attentionSection, dispositionSection, eventSections, eventsNote, exRightsSection, insiderSection, meetingSection, monthRows,
  nextDayWords, paidTodaySection, paymentSection, revenueSection, riverSection
} from '../app/utils/holdings-digest.ts'

// 網站裡是自動匯入的
Object.assign(globalThis, { groupThousands, formatMoney, securityPath, withExType, EX_TYPE_LABELS, monthDay, shortDayLabel, negativeEventLabel, taipeiMinute, RIVER_ZONE_NAMES, periodText, priceText, ratioText, lotsText, sharesOf, transferMethodText })

const dividend = fields => ({ symbol: '2330', exDividendDate: null, exRightsDate: null, paymentDate: null, stockDividendDistributionDate: null, payoutStatus: 'announced', cashDividend: null, stockDividendRatio: null, sharesHeld: 3000, sharesHeldIsEstimate: true, cashAmount: null, stockShares: null, fractionalShares: null, ...fields })
const today = '2026-12-10'
const items = section => section.items.map(({ symbol, meta = null, strong = false, headline = null, detail = null, tag = null }) => [symbol, meta, strong, headline, detail, tag])

// 今天入帳：現金與配股各一列，金額在右邊粗體；ETF 寫收益分配；金額還沒公布不粗體；別天入帳的不列
const paid = paidTodaySection([
  dividend({ symbol: '00878', paymentDate: today, cashAmount: 1540.4, payoutStatus: 'paid' }),
  dividend({ symbol: '1101', paymentDate: today, cashAmount: 3100, stockDividendDistributionDate: today, stockShares: 120 }),
  dividend({ symbol: '1216', paymentDate: today }),
  dividend({ symbol: '2412', paymentDate: '2026-12-26', cashAmount: 3600 })
], today)
assert.equal(paid.label, '今天入帳')
assert.deepEqual(items(paid), [
  ['00878', '1,540 元', true, null, '收益分配', null],
  ['1101', '3,100 元', true, null, '現金股利', null],
  ['1101', '120 股', true, null, '配股', null],
  ['1216', '金額還沒公布', false, null, '現金股利', null]
])
assert.equal(paidTodaySection([dividend({ paymentDate: '2026-12-26' })], today), null, '沒有今天入帳的就沒有這一段')

// 下一個交易日除權息：預估在右邊；同一段有除息也有除權，小標寫「除權息」、每一列寫出自己是哪一種；入帳日沒公布要說；
// 除息與除權不同天的只留那一天的那一半
const next = '2026-12-11'
const ex = exRightsSection([
  dividend({ symbol: '2412', exDividendDate: next, cashDividend: 1.2, cashAmount: 3600, paymentDate: '2026-12-26' }),
  dividend({ symbol: '1216', exDividendDate: next, cashDividend: 2.70000137, cashAmount: 8100 }),
  dividend({ symbol: '2002', exRightsDate: next, stockDividendRatio: 0.05, stockShares: 150 }),
  dividend({ symbol: '2881', exDividendDate: next, exRightsDate: next, cashDividend: 1, cashAmount: 3000, stockDividendRatio: 0.03, stockShares: 90, paymentDate: '2027-01-05' }),
  dividend({ symbol: '2603', exDividendDate: '2026-12-18', exRightsDate: next, cashDividend: 5, cashAmount: 15000, stockDividendRatio: 0.1, stockShares: 300 })
], next)
assert.equal(ex.label, '除權息')
assert.deepEqual(items(ex), [
  ['1216', '預估 8,100 元', true, null, '除息・每股 2.7 元・你有 3,000 股・入帳日還沒公布', null],
  ['2002', '預估 150 股', true, null, '除權・每股配 0.05 股・你有 3,000 股', null],
  ['2412', '預估 3,600 元', true, null, '除息・每股 1.2 元・你有 3,000 股・12/26 入帳', null],
  ['2603', '預估 300 股', true, null, '除權・每股配 0.1 股・你有 3,000 股', null],
  ['2881', '預估 3,000 元、90 股', true, null, '除權息・每股 1 元、配 0.03 股・你有 3,000 股・1/5 入帳', null]
])
const exOnly = exRightsSection([dividend({ exDividendDate: next })], next)
assert.equal(exOnly.label, '除息', '只有一種就寫那一種')
assert.deepEqual(items(exOnly), [['2330', null, false, null, '每股金額還沒公布・你有 3,000 股・入帳日還沒公布', null]], '金額還沒公布：沒有預估')

// 增資繳款：認購價在右邊（還沒定價要說），繳款期間與每仟股一行
assert.deepEqual(items(paymentSection([
  { symbol: '6488', companyName: '環球晶', exRightsDate: '2026-11-20', subscriptionPaymentStartDate: '2026-12-01', subscriptionPaymentEndDate: '2026-12-11', stockHoldingRatio: 85.45708866, subscriptionPricePerShare: 120, paymentPhase: 'in_progress', paymentPeriodNullReason: null },
  { symbol: '3008', companyName: null, exRightsDate: null, subscriptionPaymentStartDate: null, subscriptionPaymentEndDate: null, stockHoldingRatio: null, subscriptionPricePerShare: null, paymentPhase: 'unknown', paymentPeriodNullReason: 'not_announced' }
])), [
  ['3008', '還沒定價', false, null, '繳款 還沒公告', null],
  ['6488', '認購價 120 元', false, null, '繳款 12/1～12/11・每仟股可認購 85.4571 股', null]
])
assert.equal(paymentSection([]), null)

// 河道位置：0 破底、1 底層；比值在右邊（還沒有就只寫位置）；不認得的位置不列
const bands = [
  { symbol: '2454', peRatioRiverBand: 1, knowledgeDate: '2026-12-09', riverPeRatio: 11.8234 },
  { symbol: '2303', peRatioRiverBand: 0, knowledgeDate: '2026-12-10' },
  { symbol: '9999', peRatioRiverBand: 9, knowledgeDate: null }
]
const river = riverSection(bands)
assert.equal(river.label, '本益比')
assert.deepEqual(items(river), [['2303', null, true, null, '在近 5 年河流圖的破底', null], ['2454', '11.82 倍', true, null, '在近 5 年河流圖的底層', null]])
assert.deepEqual(river.items.map(item => item.to), ['/stock/2303/pe-ratio', '/stock/2454/pe-ratio'])

// 這個月入帳（照舊是表格）：今天的寫「今天」，金額沒有寫「－」，合計只加有的
const month = monthRows([
  dividend({ symbol: '00878', exDividendDate: '2026-11-18', paymentDate: today, cashAmount: 1540 }),
  dividend({ symbol: '2412', exDividendDate: next, paymentDate: '2026-12-26', cashAmount: 3600 }),
  dividend({ symbol: '2881', exDividendDate: '2026-12-04', paymentDate: '2026-12-30', cashAmount: null })
], today)
assert.deepEqual(month.rows.map(row => [row.symbol, row.exText, row.payText, row.amountText]), [['00878', '11/18', '今天', '1,540'], ['2412', '12/11', '12/26', '3,600'], ['2881', '12/4', '12/30', '－']])
assert.equal(month.total, '5,140')
assert.equal(month.monthText, '12 月')

// 「明天」：日曆上的明天直接寫；週五、連假前寫出下一個交易日是哪天；不知道就不寫日期
assert.deepEqual(nextDayWords(today, next), { title: '明天（12/11）有什麼？', lead: '明天' })
assert.deepEqual(nextDayWords('2026-12-11', '2026-12-14'), { title: '下一個交易日（12/14 週一）有什麼？', lead: '12/14' })
assert.deepEqual(nextDayWords(today, null), { title: '下一個交易日有什麼？', lead: '下一個交易日' })

// 公告類四種
const events = {
  materialAnnouncements: { classifiedThrough: '2026-11-30T11:29:58.000Z', entries: [
    { symbol: '2412', market: 'sii', announcementDate: today, announcedAt: null, subject: null, negativeEvent: null },
    { symbol: '1101', market: 'sii', announcementDate: '2026-12-09', announcedAt: '2026-12-09T13:30:00.000Z', subject: '公告董事會決議', negativeEvent: null },
    { symbol: '2330', market: 'sii', announcementDate: today, announcedAt: '2026-12-10T09:01:00.000Z', subject: '本公司受處分\r\n說明', negativeEvent: 'sanction' }
  ] },
  monthlyRevenues: { latestFirstSeenDate: today, latestGeneratedDate: '2026-12-09', entries: [
    { symbol: '2330', yearMonth: '2026-11', currentMonthRevenue: 523_000_000, yoyChangePct: 18.234, firstSeenDate: today, generatedDate: null },
    { symbol: '1216', yearMonth: '2026-11', currentMonthRevenue: 9_800_000, yoyChangePct: -3.4, firstSeenDate: null, generatedDate: '2026-12-09' },
    { symbol: '2603', yearMonth: '2026-11', currentMonthRevenue: null, yoyChangePct: null, firstSeenDate: today, generatedDate: null }
  ] },
  attentionStocks: { latestListDate: today, entries: [{ symbol: '3008', tradeDate: '2026-12-09', reason: '最近六個營業日累積收盤價漲幅達 32.47%' }, { symbol: '3008', tradeDate: today, reason: null }] },
  dispositionStocks: { latestListDate: today, entries: [{ symbol: '8069', startDate: '2026-12-11', endDate: '2026-12-24', status: 'upcoming' }, { symbol: '6488', startDate: today, endDate: '2026-12-23', status: 'active' }] },
  nullReason: null
}
// 處置股：期間在右邊、處置中／將處置一行
assert.deepEqual(items(dispositionSection(events)), [['6488', '12/10～12/23', false, null, '處置中', null], ['8069', '12/11～12/24', false, null, '將處置', null]])
assert.equal(dispositionSection(events).items[0].to, '/stock/6488')
// 注意股：名單日在右邊、原因一行（沒有原因寫「列為注意股」）
assert.deepEqual(items(attentionSection(events)), [['3008', '12/9', false, null, '最近六個營業日累積收盤價漲幅達 32.47%', null], ['3008', '12/10', false, null, '列為注意股', null]])
// 重大訊息：新的在上面；今天的寫時刻（台北），前一天的連日期，沒有時刻的今天那則右邊空著；主旨一行（換行換成空白），負面事件是標籤
const news = announcementSection(events, today)
assert.deepEqual(items(news), [
  ['2330', '17:01', false, '本公司受處分 說明', null, '受處分'],
  ['1101', '12/9 21:30', false, '公告董事會決議', null, null],
  ['2412', null, false, '（沒有主旨）', null, null]
])
assert.deepEqual(news.items.map(item => item.to), ['/stock/2330/announcements', '/stock/1101/announcements', '/stock/2412/announcements'])
// 月營收：同一個月寫進小標；營收、年增率兩個數字，年減寫「年減」不寫負號，營收千元，沒有的寫「－」
const revenue = revenueSection(events)
assert.equal(revenue.label, '11 月營收')
assert.deepEqual(revenue.items.map(item => [item.symbol, ...item.figures]), [['1216', '98億元', '年減 3.40%'], ['2330', '5,230億元', '年增 18.23%'], ['2603', '－', '']])
const twoMonths = revenueSection({ monthlyRevenues: { entries: [
  { symbol: '2330', yearMonth: '2026-11', currentMonthRevenue: 523_000_000, yoyChangePct: 1 },
  { symbol: '2412', yearMonth: '2026-10', currentMonthRevenue: 18_640_000, yoyChangePct: 2.1 }
] } })
assert.equal(twoMonths.label, '月營收', '不同月就把月份寫在營收前面')
assert.deepEqual(twoMonths.items.map(item => item.figures[0]), ['11 月 5,230億元', '10 月 186.4億元'])
assert.equal(revenueSection(undefined), null)

// 內部人申報轉讓：一檔一列，好幾位申報的合計張數、寫幾位；方式與申報日相同只寫一次。上游讀不到（null）或還沒有這一類就沒有這一段
const declare = fields => ({ declarationDate: '2026-12-09', transferMethod: '贈與', plannedTransferShares: { own: 5_440_000, trust: 0 }, transferStartDate: '2026-12-12', transferEndDate: '2026-12-14', ...fields })
const insiders = insiderSection({ insiderTransfers: { latestDeclarationDate: '2026-12-09', entries: [
  declare({ symbol: '2313', declarantRole: '經理人本人' }),
  declare({ symbol: '1216', declarantRole: '董事本人', transferMethod: '一般交易(每日得轉讓股數限制)', plannedTransferShares: { own: 900, trust: null } }),
  declare({ symbol: '2313', declarantRole: '經理人配偶', plannedTransferShares: { own: 700_000, trust: 85_000 } })
] } })
assert.deepEqual([insiders.label, ...items(insiders)], ['內部人申報轉讓', ['1216', '不到 1 張', true, null, '董事本人・一般交易（每日有上限）・12/9 申報', null], ['2313', '6,225 張', true, null, '2 位內部人・贈與・12/9 申報', null]])
assert.equal(insiders.items[1].to, '/stock/2313/insider-transfers')
assert.deepEqual([insiderSection({ insiderTransfers: null }), insiderSection(events)], [null, null])

// 股東會：常會、臨時會，不認得的寫股東會
assert.deepEqual(items(meetingSection({ latestGeneratedDate: '2026-12-09', entries: [
  { symbol: '2412', meetingDate: next, meetingType: 'regular' },
  { symbol: '1216', meetingDate: next, meetingType: 'special' },
  { symbol: '9999', meetingDate: next, meetingType: 'other' }
] })), [['1216', '股東臨時會', false, null, null, null], ['2412', '股東常會', false, null, null, null], ['9999', '股東會', false, null, null, null]])

// 沒有列的段落拿掉，其餘照給的順序
assert.deepEqual(eventSections([dispositionSection(events), paidTodaySection([], today), revenueSection(events)]).map(section => section.key), ['disposition', 'revenue'])

// 底下那一行：重大訊息到哪一刻（台北時間）、收盤資料（名單與河道裡最新的一天）；列出注意股或處置股才寫交易所的出處，括號寫是哪幾種
assert.deepEqual(eventsNote(events, ['2026-12-08']), { text: '重大訊息到 11/30 19:29・收盤資料 12/10', credit: '資料來源：臺灣證券交易所、證券櫃檯買賣中心（注意股、處置股）' })
assert.deepEqual(eventsNote({ ...events, attentionStocks: { latestListDate: '2026-12-09', entries: [] } }, []), { text: '重大訊息到 11/30 19:29・收盤資料 12/10', credit: '資料來源：臺灣證券交易所、證券櫃檯買賣中心（處置股）' })
assert.deepEqual(eventsNote(undefined, ['2026-11-27']), { text: '收盤資料 11/27', credit: null })
assert.deepEqual(eventsNote(undefined), { text: null, credit: null })

console.log('PASS: holdings digest text')

// 側欄的資料時間（2026-12-07）：下一個交易日寫日期與星期；沒有就不寫
{
  const { nextTradeDayLine } = await import('../app/utils/holdings-digest.ts')
  assert.equal(nextTradeDayLine('2026-12-14'), '下一個交易日 12/14 週一')
  assert.equal(nextTradeDayLine(null), null)
  assert.equal(nextDayWords('2026-12-11', '2026-12-14').title, '下一個交易日（12/14 週一）有什麼？')
}
