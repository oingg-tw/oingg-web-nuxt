// The one runnable check for buildStatementLines (app/utils/financial-statement-rows.ts): GL order with totals after
// their details, the concise threshold, 「其他」 = total − Σ(weight × shown children), weights of −1 (costs), anchoring to the
// nearest ancestor with a value, ancestors of shown lines always shown, non-amount units only when expanded, empty lines
// dropped. Pure, no network.
//
// Run: node scripts/check-statement-lines.mjs
import { STATEMENT_DEFINITIONS, buildStatementLines, statementChangePercent, statementPeriodLabel } from '../app/utils/financial-statement-rows.ts'
import { percentileRank } from '../app/utils/percentile.ts'
import { yearAgoClause } from '../app/utils/stock-answers.ts'
import { clampDescription } from '../app/utils/stock-digest.ts'
import { fixedRateText, groupThousands } from '../shared/utils/number-format.ts'

Object.assign(globalThis, { STATEMENT_DEFINITIONS, fixedRateText, groupThousands, formatSignificantDigits: value => `約${value}` })
const { formatProvenanceValue, opensFullYear, opensStatement, provenanceGroups, provenanceSourceText } = await import('../app/utils/metric-provenance-format.ts')

let failures = 0
const assert = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// 頁面描述的截斷：收在完整的一句；那樣不到 60 字才收在逗號
const full = `${'一'.repeat(64)}。`
assert(clampDescription(`${full}數字越低，${'二'.repeat(30)}。`) === full, '描述收在完整的一句')
assert(clampDescription(`短。${'三'.repeat(70)}，${'四'.repeat(30)}。`) === `短。${'三'.repeat(70)}。`, '一句太短時收在逗號')
assert(clampDescription(`短。${'三'.repeat(62)}，跟證交所、櫃買中心${'四'.repeat(30)}。`) === `短。${'三'.repeat(62)}。`, '收在逗號，不停在並列的詞中間')
// 描述裡的百分位：最新值比歷史每一筆都高時是 100，不是 133（6965 的四筆）
assert(percentileRank([1, 2, 3, 4], 9) === 100 && percentileRank([1, 2, 3, 4], 1) === 0 && percentileRank([1, 2, 3, 4], 0) === 0, '百分位在 0～100 之間')

const col = (statement, key, gl, parent = null, weight = 1, total = false, unit = '千元') => ({ key, statement, label: key, gl, parent, weight, total, unit })
const columns = [
  col('balanceSheet', 'assets', '1XXX', null, 1, true),
  col('balanceSheet', 'current_assets', '11XX', 'assets', 1, true),
  col('balanceSheet', 'cash', '1100', 'current_assets'),
  col('balanceSheet', 'receivables', '1170', 'current_assets'),
  col('balanceSheet', 'tiny', '1200', 'current_assets'),
  // 父欄位這一期沒有數字：要掛到 current_assets，加減方向沿路相乘（-1 × -1 = +1）
  col('balanceSheet', 'empty_total', '1290', 'current_assets', -1, true),
  col('balanceSheet', 'orphan', '1300', 'empty_total', -1),
  col('balanceSheet', 'noncurrent_assets', '15XX', 'assets', 1, true),
  col('balanceSheet', 'ppe', '1600', 'noncurrent_assets'),
  // 合計本身很小（0.5%），但底下有大的科目：一定要列
  col('balanceSheet', 'misc_total', '1900', 'noncurrent_assets', 1, true),
  col('balanceSheet', 'misc_big', '1910', 'misc_total'),
  col('balanceSheet', 'misc_negative', '1920', 'misc_total'),
  col('balanceSheet', 'never_filed', '1950', 'noncurrent_assets'),
  col('balanceSheet', 'zero_line', '1960', 'noncurrent_assets'),
  col('balanceSheet', 'share_count', '', null, 1, false, '股'),
  col('incomeStatement', 'gross_profit', '5900', null, 1, true),
  col('incomeStatement', 'revenue', '4000', 'gross_profit'),
  col('incomeStatement', 'operating_costs', '5000', 'gross_profit', -1),
  // 現金流量表的段落代碼：本期增減 EEEE 底下有營業 AAAA（A10000…），期初 E00100、期末 E00200 是另外的最上層；沒有 GL 的排最後
  col('cashFlowStatement', 'increase', 'EEEE', null, 1, true),
  col('cashFlowStatement', 'operating', 'AAAA', 'increase', 1, true),
  col('cashFlowStatement', 'pretax', 'A10000', 'operating'),
  col('cashFlowStatement', 'fx', 'DDDD', 'increase'),
  col('cashFlowStatement', 'beginning', 'E00100'),
  col('cashFlowStatement', 'ending', 'E00200'),
  col('cashFlowStatement', 'no_gl_root', ''),
  // 合計底下只有一個子科目、金額一樣：只留合計（基準 assets 給 1000，子科目 70% 一定過門檻）
  col('balanceSheet', 'profit', '3900', null, 1, true),
  col('balanceSheet', 'continuing_profit', '3800', 'profit')
]
const balance = {
  assets: 1000, current_assets: 600, cash: 300, receivables: 250, tiny: 5, empty_total: null, orphan: 45,
  noncurrent_assets: 400, ppe: 380, misc_total: 5, misc_big: 50, misc_negative: -45, never_filed: null, zero_line: 0, share_count: 123
}
const keys = lines => lines.map(line => line.key)

console.log('資產負債表，預設精簡（≥2% 總資產）')
{
  const { lines, hidden } = buildStatementLines(columns, 'balanceSheet', balance, null, false)
  assert(same(keys(lines), ['cash', 'receivables', 'orphan', 'current_assets__other', 'current_assets', 'ppe', 'misc_big', 'misc_negative', 'misc_total', 'noncurrent_assets__other', 'noncurrent_assets', 'assets']),
    `明細在前、合計在後，依 GL 排（實得 ${keys(lines).join(',')}）`)
  assert(lines.find(line => line.key === 'current_assets__other')?.current === 5, '「其他」＝流動資產 600 −（300＋250＋45），小科目 tiny 併進去')
  assert(lines.find(line => line.key === 'orphan') !== undefined, '父欄位沒有數字的科目掛到最近有數字的祖先')
  assert(lines.find(line => line.key === 'misc_total')?.total === true, '合計本身低於門檻，但底下有列出的科目：照樣列、而且是合計')
  assert(lines.find(line => line.key === 'noncurrent_assets__other')?.current === 15, '非流動資產的「其他」＝400 −（380＋5），沒收錄的子科目都在這裡')
  assert(!keys(lines).includes('misc_total__other'), '50 + (−45) = 5：雜項合計沒有「其他」')
  assert(!keys(lines).includes('never_filed') && !keys(lines).includes('zero_line'), '沒申報、是 0 的科目不列')
  assert(!keys(lines).includes('share_count'), '股數不是金額，精簡模式不列')
  assert(!keys(lines).includes('tiny'), '低於門檻的明細不單獨列')
  assert(hidden === 2, `精簡模式藏了 2 個有數字的科目（tiny、股數），實得 ${hidden}`)
}

console.log('資產負債表，展開全部')
{
  const { lines, hidden } = buildStatementLines(columns, 'balanceSheet', balance, null, true)
  assert(keys(lines).includes('tiny') && keys(lines).includes('share_count'), '展開後 tiny 與股數都在')
  assert(!keys(lines).includes('current_assets__other'), '流動資產的明細加起來剛好 600：沒有「其他」')
  assert(hidden === 0, '展開時沒有藏起來的')
}

console.log('損益表：營業成本是減項')
{
  const exact = buildStatementLines(columns, 'incomeStatement', { gross_profit: 40, revenue: 100, operating_costs: 60 }, null, false).lines
  assert(same(keys(exact), ['revenue', 'operating_costs', 'gross_profit']), '營收、成本、毛利依序')
  assert(!keys(exact).includes('gross_profit__other'), '100 − 60 = 40：沒有「其他」')
  const off = buildStatementLines(columns, 'incomeStatement', { gross_profit: 41, revenue: 100, operating_costs: 60 }, { gross_profit: 30, revenue: 90, operating_costs: 60 }, false).lines
  const other = off.find(line => line.key === 'gross_profit__other')
  assert(other?.current === 1 && other?.prior === 0, '「其他」兩期各自算：當期 1、去年同期 0')
}

console.log('現金流量表的段落順序（GL 有字母也有數字）')
{
  const flows = { operating: 100, pretax: 80, fx: -5, increase: 95, beginning: 1000, ending: 1095, no_gl_root: -30 }
  const order = keys(buildStatementLines(columns, 'cashFlowStatement', flows, null, true).lines)
  assert(same(order, ['pretax', 'operating__other', 'operating', 'fx', 'increase', 'beginning', 'ending', 'no_gl_root']),
    `營業 → 匯率 → 本期增減 → 期初 → 期末 → 沒有 GL 的（實得 ${order.join(',')}）`)
}

console.log('合計底下只有一個一樣的子科目')
{
  const merged = keys(buildStatementLines(columns, 'balanceSheet', { assets: 1000, profit: 700, continuing_profit: 700 }, { assets: 1000, profit: 400, continuing_profit: 400 }, false).lines)
  assert(merged.includes('profit') && !merged.includes('continuing_profit'), `兩期都一樣：只留合計（實得 ${merged.join(',')}）`)
  const differs = keys(buildStatementLines(columns, 'balanceSheet', { assets: 1000, profit: 700, continuing_profit: 700 }, { assets: 1000, profit: 400, continuing_profit: 390 }, false).lines)
  assert(differs.includes('continuing_profit') && differs.includes('profit__other'), `去年同期不一樣：子科目與「其他」都要列（實得 ${differs.join(',')}）`)
}

console.log('增減%：數據中台改送 JSON 數字（2026-11-03），字串與數字都收，0 是有值')
assert(statementChangePercent(120, 100) === '20.00%' && statementChangePercent(120, 100) === '20.00%', '字串與數字算出一樣的增減%')
assert(statementChangePercent(0, 100) === '−100.00%', `當期是 0：算得出（實得 ${statementChangePercent(0, 100)}）`)
assert(statementChangePercent(null, 100) === '－' && statementChangePercent(100, 0) === '－', '缺值、或去年同期是 0：寫「－」')
assert(statementChangePercent(-10817304, -539360) === '−1,905.58%', `千分位（實得 ${statementChangePercent(-10817304, -539360)}）`)

console.log('答句跟去年同期比：兩期都沒虧損才寫百分比，有一期虧損就寫去年同期的數字（2026-12-16，華紙、正達）')
for (const [now, before, expected] of [[120, 100, '年增 20.00%'], [80, 100, '年減 20.00%'], [0, 100, '年減 100.00%'], [-597, -318, '去年同期 -318'], [603, -153, '去年同期 -153'], [-39, 49, '去年同期 49'], [100, 0, '去年同期 0'], [100, null, null]]) {
  const clause = yearAgoClause(now, before, statementChangePercent(now, before), String)
  assert(clause === expected, `${before} → ${now}：${expected}（實得 ${clause}）`)
}

console.log('欄名：資產負債表是季底那一天，損益表與現金流量表是單季；只有年初累計的才從 1 月寫起（2026-12-15 以前單季的數字一律寫成累計）')
for (const [label, ...period] of [
  ['2026年09/30', 2026, 3, 'balanceSheet'],
  ['2026年07/01–09/30', 2026, 3, 'incomeStatement'],
  ['2025年10/01–12/31', 2025, 4, 'cashFlowStatement'],
  ['2026年01/01–06/30', 2026, 2, 'incomeStatement', true]
]) assert(statementPeriodLabel(...period) === label, `${label}（實得 ${statementPeriodLabel(...period)}）`)

console.log('計算依據的列：點開的那一份報表要有同一個數字。重編過的季，那一季的報表還是原本申報的，不能點（2026-12-16）')
for (const [role, opens, source, extra] of [
  ['近一年 淨利（115 年第 1 季）', true, '損益表'],
  ['近一年 淨利（115 年第 1 季重編後）', false, '損益表（年初至今減其他季）'],
  ['近一年 淨利（114 年下半年）', true, '損益表（全年減上半年）'],
  // 每股盈餘的近四季（2026-12-19 起）：去年年報開全年那一份，累計數報表頁沒有
  ['每股盈餘（2025 年年報，元）', true, '損益表'],
  ['減：每股盈餘（2025 年前 3 季累計，元）', false, '損益表'],
  ['存貨（這一期沒有這個科目）', false, '損益表', { fieldKey: null }],
  ['收盤價', false, '收盤價 1550（2025-12-31）', { type: 'other', statementType: null, fieldKey: null, sourceDescription: '收盤價 1550（2025-12-31）' }]
]) {
  const entry = { role, fiscalYear: 2026, fiscalQuarter: 1, value: 1, type: 'statementField', statementType: 'incomeStatement', fieldKey: 'profit_loss', ...extra }
  assert(opensStatement(entry) === opens && provenanceSourceText(entry) === source, `${role}：${opens ? '能點' : '不能點'}，來源「${source}」（實得 ${opensStatement(entry)}「${provenanceSourceText(entry)}」）`)
}

assert(opensFullYear({ role: '每股盈餘（2025 年年報，元）' }, false) && !opensFullYear({ role: '近四季淨利（2025 年第 4 季）' }, false) && opensFullYear({ role: '營業現金流（2025 年全年）' }, true), '年報與年度的列開全年那一份，單季的開那一季')
console.log('計算依據的數值：一百萬以下寫完整的數字，讀者驗算得出來（2026-12-25）')
{
  const texts = [27988, 2113.6706, -34.7, 0.0227, 1200000, null].map(value => formatProvenanceValue({ type: 'other', value }))
  assert(texts.join('、') === '27,988、2,113.67、−34.7、0.0227、約1200000、－', `實得 ${texts.join('、')}`)
}

console.log('計算依據分組：同一個項目的好幾期收成一組、只寫季別；分不出是哪一期的不收（2026-12-22）')
{
  const row = (role, fiscalYear, fiscalQuarter) => ({ role, fiscalYear, fiscalQuarter, value: 1, type: 'statementField', statementType: 'incomeStatement', fieldKey: 'x' })
  const shape = entries => provenanceGroups(entries).map(({ topic, rows }) => `${topic ?? '單列'}：${rows.map(({ label }) => label).join('、')}`).join('｜')
  for (const [entries, expected] of [
    // 營收與毛利交錯著列：歸成兩組
    [[row('近四季營收（2026 年第 2 季）', 2026, 2), row('近四季毛利（2026 年第 2 季）', 2026, 2), row('近四季營收（2026 年第 3 季）', 2026, 3), row('近四季毛利（2026 年第 3 季）', 2026, 3)], '近四季營收：2026 Q2、2026 Q3｜近四季毛利：2026 Q2、2026 Q3'],
    // 季別寫在前面、括號裡還有別的說明
    [[row('2026 年第 2 季季末權益', 2026, 2), row('2026 年第 3 季季末權益', 2026, 3), row('近四季資本支出（2026 年第 2 季，流出是負數）', 2026, 2), row('近四季資本支出（2026 年第 3 季，流出是負數）', 2026, 3)], '季末權益：2026 Q2、2026 Q3｜近四季資本支出（流出是負數）：2026 Q2、2026 Q3'],
    // 重編後、下半年留在季別上
    [[row('近四季淨利（114 年下半年）', 2025, 4), row('近四季淨利（115 年第 1 季重編後）', 2026, 1)], '近四季淨利：2025 年下半年、2026 Q1（重編後）'],
    // 只有一期、同一年配四次股利：照舊一列一列寫全名
    [[row('本季季末權益', 2026, 3), row('近四季營收（2026 年第 3 季）', 2026, 3), row('2025 年度宣告的現金股利（元／股）', 2025, null), row('2025 年度宣告的現金股利（元／股）', 2025, null)], '單列：本季季末權益｜單列：近四季營收（2026 年第 3 季）｜單列：2025 年度宣告的現金股利（元／股）｜單列：2025 年度宣告的現金股利（元／股）']
  ]) assert(shape(entries) === expected, `${expected}（實得 ${shape(entries)}）`)
}

if (failures) {
  console.log(`\n${failures} 項失敗`)
  process.exit(1)
}
console.log('\n全部通過')
