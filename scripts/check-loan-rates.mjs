// 評估房貸利率的分組與答句（app/utils/loan-rates.ts）。數字是編的，只看邏輯。Run: node scripts/check-loan-rates.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { groupName, pickedGroup, RATE_FACTORS, rateCheckAnswer, rateRange, rateRows } from '../app/utils/loan-rates.ts'
import { SAMPLE_RATES } from './loan-rates-sample.mjs'

const factorOf = name => RATE_FACTORS.find(({ factor }) => factor === name)
const picked = (name, answer) => pickedGroup(SAMPLE_RATES, factorOf(name), answer)

// 分段含下限、不含上限；最後一段沒有上限；沒填、或填了來源沒有的都是沒有
assert.deepEqual([0, 2.9, 3, 35, 36, 80].map(age => picked('building_age', age).code), ['0', '0', '3', '3', '36', '36'])
assert.deepEqual([undefined, ''].map(answer => picked('building_age', answer)), [undefined, undefined])
assert.equal(picked('age', 15), undefined, '比最年輕的一組還小')
assert.equal(picked('county', 'Q'), undefined)
assert.deepEqual(SAMPLE_RATES.factors.find(({ factor }) => factor === 'building_age').groups.map(group => groupName(group, factorOf('building_age'))), ['不到 3 年', '3～36 年', '36 年以上'])

// 都沒填：每一種條件寫最低到最高，鄉鎮沒選縣市不列
const empty = rateRows(SAMPLE_RATES, {})
assert.deepEqual(empty.map(row => row.name), ['縣市', '房屋類型', '屋齡', '年齡', '年收入'])
assert.deepEqual(empty[2], { name: '屋齡', group: null, rate: '2.30～2.60', gap: '－', loanToValue: '65～75' })
assert.equal(rateRange(SAMPLE_RATES, {}), null)
assert.equal(rateCheckAnswer(SAMPLE_RATES, {}), '2026 Q3 新借的房貸，全部平均 2.40%。填幾個條件，看跟你同一組的人借到多少。')

const answers = { county: 'F', township: '65000010', building_age: 40, age: 35 }
const rows = rateRows(SAMPLE_RATES, answers)
assert.deepEqual(rows.map(row => [row.group, row.rate, row.gap]), [['新北市', '2.40', '一樣'], ['板橋區', '－', '－'], [null, '2.35～2.55', '－'], ['36 年以上', '2.60', '+0.20'], ['30～40 歲', '2.31', '−0.09'], [null, '2.20～2.50', '－']])
// 板橋區筆數太少、沒有平均：不算進「幾個條件」
assert.equal(rateCheckAnswer(SAMPLE_RATES, answers), '你填的 3 個條件，平均利率在 2.31%～2.60% 之間；2026 Q3 新借的房貸，全部平均 2.40%。')
assert.match(rateCheckAnswer(SAMPLE_RATES, { age: 35 }), /^你填的 1 個條件，平均利率是 2.31%；/)
console.log('check-loan-rates: ok')
