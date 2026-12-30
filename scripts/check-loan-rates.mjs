// 評估房貸利率的列與答句（app/utils/loan-rates.ts）。數字是編的，只看邏輯。Run: node scripts/check-loan-rates.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { rateCheckAnswer, rateGroups, ratePeriod, rateRange, rateRows } from '../app/utils/loan-rates.ts'
import { SAMPLE_RATES } from './loan-rates-sample.mjs'

const cells = answers => rateRows(SAMPLE_RATES, answers).map(row => [row.name, row.note, row.rate, row.gap, ...(row.few ? [row.few] : [])])

assert.deepEqual([['2026-07', '2026-09'], ['2025-11', '2026-01'], ['2026-09', '2026-09']].map(([startYearMonth, endYearMonth]) => ratePeriod({ startYearMonth, endYearMonth })), ['2026 年 7～9 月', '2025 年 11 月～2026 年 1 月', '2026 年 9 月'])

// 都沒選：每一種條件寫最低到最高，沒選縣市就沒有鄉鎮
assert.deepEqual(cells({}), [['縣市', '還沒選', '2.36～2.40', '－'], ['屋齡', '還沒選', '2.30～2.60', '－'], ['年齡', '還沒選', '2.35～2.50', '－'], ['年收入', '還沒選', '2.20～2.50', '－']])
assert.equal(rateRange(SAMPLE_RATES, {}), null)
assert.equal(rateCheckAnswer(SAMPLE_RATES, {}), '2026 年 7～9 月新借的房貸，全部平均 2.44%。選幾個條件，看跟你同一組的人借到多少。')

// 選了：跟同一種條件的平均比，不跟全部的比（新北 2.40 比全部的 2.44 低，但跟各縣市平均一樣）；不到 30 筆的寫出筆數
const answers = { county: 'F', township: '65000010', building_age: 'building_age_36_over', age: 'age_30_35' }
assert.deepEqual(cells(answers), [
  ['新北市', '縣市平均 2.40', '2.40', '一樣'],
  ['板橋區', '鄉鎮市區平均 2.40', '2.42', '+0.02', '只有 12 筆，樣本少'],
  ['超過 36 年', '屋齡平均 2.42', '2.60', '+0.18'],
  ['30～35 歲', '年齡平均 2.44', '2.35', '−0.09'],
  ['年收入', '還沒選', '2.20～2.50', '－']
])
assert.equal(rateCheckAnswer(SAMPLE_RATES, answers), '你選的 4 個條件，平均利率在 2.35%～2.60% 之間；2026 年 7～9 月新借的房貸，全部平均 2.44%。')
assert.match(rateCheckAnswer(SAMPLE_RATES, { age: 'age_30_35' }), /^你選的 1 個條件，平均利率是 2.35%；/)
// 來源沒公布的組當成還沒選；新竹市沒有分區，不畫那一列
assert.deepEqual(cells({ county: 'F', township: '65000290' })[1], ['鄉鎮市區', '還沒選', '2.42', '－'])
assert.deepEqual(cells({ county: 'O' }).map(([name]) => name), ['新竹市', '屋齡', '年齡', '年收入'])
// 別的縣市的鄉鎮不算
assert.equal(rateRange(SAMPLE_RATES, { county: 'A', township: '65000010' }).count, 1)
// 縣市由北到南，不照代碼
const counties = [...'ABCDEFGHIJKMNOPQTUVWX'].map(code => ({ code }))
assert.equal(rateGroups({ factors: [{ factor: 'county', groups: counties }] }, 'county', {}).map(group => group.code).join(''), 'AFCHOJKBNMPIQDETGUVXW')
console.log('check-loan-rates: ok')
