// 每股盈餘頁「沒算進每股盈餘的賣股利益」（shared/utils/disposal-gain.ts）：哪些公司有這一段、答句。數字是 2026-12-25 DEV 的富邦金與台積電
// Run: node scripts/check-disposal-gain.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { disposalGainAnswer, disposalGainRows, hasDisposalGain } from '../shared/utils/disposal-gain.ts'

const CODE = 'fvociEquityDisposalGainPerShare'
const rowsOf = list => disposalGainRows(list.map(([fiscalYear, fiscalQuarter, eps, gain]) => ({ fiscalYear, fiscalQuarter, values: { eps: { value: eps }, [CODE]: gain === null ? null : { value: gain } } })), CODE)
const fubon = rowsOf([[2025, 3, 2.82, 0.04], [2025, 4, 2.08, 0.02], [2026, 1, 2.4, 2.34], [2026, 2, 4.27, 4.16], [2026, 3, 2.13, 2.26]])
assert.equal(hasDisposalGain(fubon), true)
assert.equal(disposalGainAnswer(fubon), '2026 Q3 賣掉長期持有的股票，每股另外賺 2.26 元，直接進保留盈餘，不算在每股盈餘 2.13 元裡；近四季合計 8.78 元。')
// 不到一成、不到 0.1 元的不列；缺一季（只申報半年報、那一季沒有值）加不成近四季，也不列
assert.equal(hasDisposalGain(rowsOf([[2025, 4, 19, 0.02], [2026, 1, 22, 0], [2026, 2, 27, 0.22], [2026, 3, 29.43, 0.02]])), false)
assert.equal(hasDisposalGain(rowsOf([[2025, 4, 0.1, 0.02], [2026, 1, 0.1, 0.02], [2026, 2, 0.1, 0.02], [2026, 3, 0.1, 0.02]])), false)
assert.equal(hasDisposalGain(rowsOf([[2025, 3, 1, 1], [2025, 4, 1, 1], [2026, 1, 1, null], [2026, 2, 1, 1], [2026, 3, 1, 1]])), false)
assert.equal(hasDisposalGain([]), false)
// 虧的說從保留盈餘扣掉；最新一季沒有的只說近四季
assert.equal(disposalGainAnswer(rowsOf([[2025, 4, 2, 0], [2026, 1, 2, 0], [2026, 2, 3, -0.09], [2026, 3, -0.5, -5]])), '2026 Q3 賣掉長期持有的股票，每股另外虧 5.00 元，直接從保留盈餘扣掉，不算在每股盈餘 −0.50 元裡；近四季合計 −5.09 元。')
assert.equal(disposalGainAnswer(rowsOf([[2025, 4, 2, 0], [2026, 1, 2, 3], [2026, 2, 3, 0], [2026, 3, 1, 0]])), '近四季賣掉長期持有的股票，每股合計賺 3.00 元，直接進保留盈餘，不算在每股盈餘裡；最新的 2026 Q3 沒有。')
for (const text of [disposalGainAnswer(fubon)]) assert.ok(text.length <= 80, `${text.length} 字`)
console.log('check-disposal-gain: ok')
