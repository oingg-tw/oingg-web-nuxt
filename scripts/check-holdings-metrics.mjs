// The one runnable check for app/utils/holdings-metrics.ts, against 業務中台's synthetic fixtures in
// scripts/fixtures/holdings/ (synthetic ledger, no user data — see that folder's README). Pure, no network.
//
// Run: node scripts/check-holdings-metrics.mjs
import { readFileSync } from 'node:fs'
import { BANNED_WORDS } from '../shared/utils/compliance-words.ts'
import { COVARIANCE_MIN_DAYS, NO_RISK_FREE, UNDER_A_YEAR, firstReason, holdingsMetricText, otherBenchmarkRows, partialCoverageText, riskFreeLine, sampleShortfall } from '../app/utils/holdings-metrics.ts'

let failures = 0
const assert = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }
const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/holdings/${name}.json`, import.meta.url), 'utf8'))

console.log('格式')
assert(holdingsMetricText(0.731248, 'signedPct', '－', 2) === '+73.12%', '報酬 +73.12%')
assert(holdingsMetricText(-0.071633, 'signedPct') === '−7.2%', '負的 α 照實寫負號')
assert(holdingsMetricText(0.000468, 'pct', '－', 2) === '0.05%', '成本率兩位小數')
assert(holdingsMetricText(-0.0000001, 'pct') === '0.0%', '四捨五入到 0 不寫成 -0.0%')
assert(holdingsMetricText(2.103793, 'ratio') === '2.10', '比值兩位小數')
assert(holdingsMetricText(9696000, 'money') === '9,696,000 元', '金額千分位')
assert(holdingsMetricText(null, 'pct', '期間未滿一年') === '期間未滿一年', 'null 顯示給定的原因')

console.log('門檻')
assert(sampleShortfall(40, COVARIANCE_MIN_DAYS) === '樣本不足（40 天，需 120 天）', '40 天不到 120')
assert(sampleShortfall(120, COVARIANCE_MIN_DAYS) === null, '剛好 120 天就夠')
assert(firstReason(null, false, 'B') === 'B' && firstReason(null) === '－', 'firstReason 取第一個成立的')

console.log('(a) 一年、全部有值')
{
  const p = fixture('a-normal-1y.performance')
  assert(riskFreeLine(p.riskFree) === '無風險利率：中央銀行公布的五大銀行一年期定存平均利率 1.70%（2026-08）', '利率日期寫 sourceYearMonth（最後一個月沿用 2026-08）')
  // 範例資料重新產生時數值會變（業務中台 用當天的市場資料），所以跟資料本身比，不寫死數字
  assert(p.riskAdjusted.sharpe !== null && holdingsMetricText(p.riskAdjusted.sharpe, 'ratio') === p.riskAdjusted.sharpe.toFixed(2), 'Sharpe 有值、兩位小數')
}

console.log('(b) 40 個交易日')
{
  const p = fixture('b-short-window.performance')
  // 「未滿一年」照 業務中台 的判定（twr 有值、annualized.twr 是 null），頁面不自己重算門檻
  assert(p.twr !== null && p.annualized.twr === null, '40 天：業務中台 判定未滿一年，不換算年化')
  const sharpe = holdingsMetricText(p.riskAdjusted.sharpe, 'ratio', firstReason(!p.riskFree && NO_RISK_FREE, sampleShortfall(p.riskAdjusted.sampleDays, COVARIANCE_MIN_DAYS)))
  assert(sharpe.startsWith('樣本不足'), `Sharpe 寫樣本不足（得到「${sharpe}」）`)
}

console.log('(c) 取不到無風險利率')
{
  const p = fixture('c-risk-free-null.performance')
  assert(riskFreeLine(p.riskFree) === null, '沒有利率那一行')
  const sharpe = holdingsMetricText(p.riskAdjusted.sharpe, 'ratio', firstReason(!p.riskFree && NO_RISK_FREE, sampleShortfall(p.riskAdjusted.sampleDays, COVARIANCE_MIN_DAYS)))
  assert(sharpe === NO_RISK_FREE, '原因是利率取不到，不是樣本不足（樣本其實夠）')
}

console.log('第二批（業務中台 9d691cd）')
{
  const b = fixture('b-short-window.realized')
  assert(b.tradeStats.sellCount === 0 && b.tradeStats.winRate === null, '沒有賣出的期間：統計全是 null（頁面改寫「這段期間沒有賣出」）')
}

console.log('(c) 風險頁：利率缺、其餘不受影響')
{
  // 這個情境只有績效那份不同；風險、已實現跟 (a) 同一份
  const r = fixture('a-normal-1y.risk')
  assert(r.portfolio.annualizedVolatility !== null, '波動度不受利率影響')
  const c = fixture('a-normal-1y.realized')
  assert(c.tradeStats.sellCount === 2 && holdingsMetricText(c.tradeStats.winRate, 'pct') === '50.0%', '已實現統計照常：2 筆賣出、獲利筆數占比 50.0%')
}

console.log('(d) 期間中才有股價、整段沒有股價')
{
  const r = fixture('d-partial-and-none-coverage.risk')
  const partial = r.holdings.find(h => h.priceHistoryAvailability === 'partial')
  const none = r.holdings.find(h => h.priceHistoryAvailability === 'none')
  assert(partial?.firstPriceDate === '2025-11-05' && partial.weight !== null, 'partial：有第一個有價日、有權重')
  assert(none && none.weight === null && none.firstPriceDate === null, 'none：權重 null、沒有日期')
  const line = partialCoverageText([{ label: '測試 00988A', priceHistoryAvailability: 'partial', firstPriceDate: '2025-11-05' }, { label: '測試 9999', priceHistoryAvailability: 'none', firstPriceDate: null }])
  assert(line === '測試 00988A 2025-11-05 起、測試 9999 無股價', `那一行的文字（得到「${line}」）`)
  const p = fixture('d-partial-and-none-coverage.performance')
  assert(Array.isArray(p.missingPrices) && JSON.stringify(p.missingPrices).includes('9999'), '報酬頁的 missingPrices 列出沒有股價的代號')
}

console.log('(a) 已實現統計')
{
  const t = fixture('a-normal-1y.realized').tradeStats
  assert(holdingsMetricText(t.winRate, 'pct') === '50.0%' && holdingsMetricText(t.profitFactor, 'ratio') === '4.04', '獲利筆數占比 50.0%、獲利因子 4.04')
  assert(holdingsMetricText(t.averageWin, 'money') === '122,382 元' && holdingsMetricText(t.averageLoss, 'money') === '−30,267 元', '平均獲利／虧損是整數元')
}

console.log('跟勞退基金、通膨、定存比')
{
  // 政府資料後台 2026-12-23 給的核對值：2024-12 底到 2026-10 底
  const item = (code, benchmarkReturn, nullReason = null) => ({ code, portfolioReturn: benchmarkReturn === null ? null : 0.324, benchmarkReturn, fromYearMonth: '2024-12', toYearMonth: benchmarkReturn === null ? null : '2026-10', nullReason })
  const rows = otherBenchmarkRows([item('labor_pension_fund', 0.4723), item('cpi', null, 'not_yet_published'), item('one_year_deposit', null, 'less_than_one_month'), item('gold', 0.5)])
  assert(rows.map(row => row.name).join('、') === '勞退基金、通膨、定存', '照順序列三種，不認得的不列')
  assert(rows[0].value === '+32.40%' && rows[0].market === '+47.23%' && rows[0].meaning === '2024 年 12 月底～2026 年 10 月底', '數字與這一列自己的起訖')
  assert(rows[1].value === '－' && rows[1].market === '－' && rows[1].meaning === '還沒公布' && rows[2].meaning === '還不滿一個月', '算不出來寫原因')
  assert(otherBenchmarkRows([item('cpi', null, 'source_unavailable')])[0].meaning === '暫時沒有資料', '上游暫時拿不到')
  assert(otherBenchmarkRows(undefined).length === 0, '業務中台還沒給這個欄位時不列')
}

console.log('用詞')
{
  const texts = [UNDER_A_YEAR, NO_RISK_FREE, sampleShortfall(1, 120), riskFreeLine(fixture('a-normal-1y.performance').riskFree)]
  const hit = BANNED_WORDS.filter(word => texts.some(text => text.includes(word)))
  assert(hit.length === 0, `沒有禁用詞${hit.length ? `（命中 ${hit.join('、')}）` : ''}`)
}

console.log(failures ? `\nFAIL: ${failures}` : '\nPASS: holdings metrics')
process.exit(failures ? 1 : 0)
