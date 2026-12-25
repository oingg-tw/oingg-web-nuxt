// 注意與處置股票頁（app/utils/market-alerts.ts）：還沒結束的處置、處置中與將處置的順序、注意股票的筆數說法
// Run: node scripts/check-market-alerts.mjs
import assert from 'node:assert/strict'
import { formatMoney } from '../shared/utils/number-format.ts'
import { attentionAnswer, attentionReasons, blockTradesAnswer, dispositionAnswer, liveDispositions, mergeMarkets } from '../app/utils/market-alerts.ts'

Object.assign(globalThis, { formatMoney })

const disposed = (symbol, start, end) => ({ symbol, companyName: symbol, market: 'sii', announcementDate: start, reason: '連續三次', dispositionStartDate: start, dispositionEndDate: end, dispositionMeasures: null })
const today = '2026-11-24'
const live = liveDispositions([
  disposed('9999', '2026-11-25', '2026-12-01'),
  disposed('3653', '2026-11-24', '2026-11-30'),
  disposed('1111', '2026-11-10', '2026-11-21'),
  disposed('2222', '2026-11-20', '2026-11-24')
], today)
// 結束日是今天的還在處置中；已經結束的不列；將處置的排最後
assert.deepEqual(live.map(item => `${item.symbol}:${item.upcoming}`), ['2222:false', '3653:false', '9999:true'])
assert.equal(dispositionAnswer(live), '目前有 2 檔處置中、1 檔即將處置。')
assert.equal(dispositionAnswer([]), '目前沒有處置中的股票。')
assert.equal(dispositionAnswer(live.slice(0, 2)), '目前有 2 檔處置中。')

const attention = (symbol, tradeDate, market = 'otc') => ({ symbol, companyName: null, market, tradeDate, reason: '', close: null, sixDayChangePct: null })
const lists = (sii, otc) => [{ market: 'sii', items: sii }, { market: 'otc', items: otc }]
assert.equal(attentionAnswer(lists([], [attention('1528', '2026-11-23'), attention('4722', '2026-11-23'), attention('1809', '2026-11-20')])), '2026-11-23 有 2 檔被列為注意股票。')
// 上市、上櫃分開讀再合併：新到舊，同一天上市在前；兩所的最近一天不同時，答句寫比較新的那一天
const siiDay = [attention('2471', '2026-11-24', 'sii'), attention('3189', '2026-11-23', 'sii')]
const otcDay = [attention('1528', '2026-11-23'), attention('1809', '2026-11-20')]
assert.deepEqual(mergeMarkets(lists(siiDay, otcDay), item => item.tradeDate).map(item => item.symbol), ['2471', '3189', '1528', '1809'])
assert.equal(attentionAnswer(lists(siiDay, otcDay)), '2026-11-24 有 1 檔被列為注意股票。')
// 上游還不認得 market：兩份都是同一份合併的清單，各留自己那一所，合起來不重複
const merged = [...siiDay, ...otcDay]
assert.equal(mergeMarkets(lists(merged, merged), item => item.tradeDate).length, 4)
// 有一份讀滿 50 筆而且全是最近那一天：可能還有沒列到的。上市讀滿、上櫃只有幾筆也算
const full = Array.from({ length: 50 }, (_, index) => attention(String(1000 + index), '2026-11-23', 'sii'))
assert.equal(attentionAnswer(lists(full, [attention('1528', '2026-11-23')])), '2026-11-23 至少有 51 檔被列為注意股票。')
// 讀滿 50 筆但最舊的一筆是前一天：最近那一天都列到了
assert.equal(attentionAnswer(lists([...full.slice(1), attention('9999', '2026-11-20', 'sii')], [])), '2026-11-23 有 49 檔被列為注意股票。')
assert.equal(attentionAnswer(lists([], [])), '最近沒有注意股票。')
// 鉅額交易的答句：兩所都收完、只有一所開始收、那天都沒有、還沒有任何資料
const trade = (symbol, companyName, market, turnoverNtd) => ({ symbol, companyName, market, tradeType: 'paired', tradePrice: 100, volume: 1000000, turnoverNtd })
const both = { sii: '2026-12-04', otc: '2026-12-04' }
const trades = [trade('2330', '台積電', 'sii', 861300000), trade('2454', '聯發科', 'sii', 808800000), trade('3529', '力旺', 'otc', 50000000)]
assert.equal(blockTradesAnswer({ tradeDate: '2026-12-04', coverage: both, entries: trades }), '2026-12-04 有上市 2 筆、上櫃 1 筆鉅額交易，合計 17.2億元；金額最大的是台積電 8.613億元、聯發科 8.088億元。')
// 上櫃還沒開始收：只算上市，並說上櫃還沒有資料（不是那天上櫃沒有成交）
assert.equal(blockTradesAnswer({ tradeDate: '2026-12-04', coverage: { sii: '2026-12-04', otc: null }, entries: trades.slice(0, 1) }), '2026-12-04 上市有 1 筆鉅額交易，合計 8.613億元；金額最大的是台積電 8.613億元。上櫃還沒有資料。')
assert.equal(blockTradesAnswer({ tradeDate: '2026-12-07', coverage: both, entries: [] }), '2026-12-07 上市櫃都沒有鉅額交易。')
assert.equal(blockTradesAnswer({ tradeDate: '2026-12-07', coverage: { sii: null, otc: '2026-12-07' }, entries: [] }), '2026-12-07 上櫃沒有鉅額交易。上市還沒有資料。')
assert.equal(blockTradesAnswer({ tradeDate: null, coverage: { sii: null, otc: null }, entries: [] }), '目前還沒有鉅額交易的資料。')
// 沒有簡稱的寫代號；兩所都收完、那天有一所沒有鉅額交易就寫 0 筆
assert.equal(blockTradesAnswer({ tradeDate: '2026-12-04', coverage: both, entries: [trade('1234', null, 'otc', 20000000)] }), '2026-12-04 有上市 0 筆、上櫃 1 筆鉅額交易，合計 2,000萬元；金額最大的是1234 2,000萬元。')
// 注意股票的原因照款拆開（DEV 2026-12-22 的真資料：大銀微系統 4576）；拆不乾淨就整段照列
assert.deepEqual(attentionReasons('最近六個營業日累積收盤價漲幅達31.71%。且12月21日之成交量為最近六十個營業日日平均成交量之5.83倍﹝第三款﹞。且12月21日之週轉率為14.57%﹝第四款﹞。12月21日之本益比為64.52，且股價淨值比為8.21﹝第六款﹞。'), [
  { clause: '第三款', text: '最近六個營業日累積收盤價漲幅達31.71%。且12月21日之成交量為最近六十個營業日日平均成交量之5.83倍' },
  { clause: '第四款', text: '12月21日之週轉率為14.57%' },
  { clause: '第六款', text: '12月21日之本益比為64.52，且股價淨值比為8.21' }
])
assert.deepEqual(attentionReasons('最近六個營業日漲幅異常﹝第一款﹞。另依其他規定公布'), [{ clause: null, text: '最近六個營業日漲幅異常﹝第一款﹞。另依其他規定公布' }])
// 上櫃的寫法：半形括號、第十三款左全形右半形
assert.deepEqual(attentionReasons('最近六個營業日累積收盤價漲幅達30.08%(第一款)。12月18日當日沖銷成交量占該日總成交量比率67.83%（第十三款)。').map(item => item.clause), ['第一款', '第十三款'])
console.log('PASS: market alerts')
