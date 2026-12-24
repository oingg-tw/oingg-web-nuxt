// 業務中台回應 → 站內形狀（shared/utils/business-shapes.ts）。Run: node scripts/check-business-shapes.mjs（selfcheck 也會跑）
import assert from 'node:assert/strict'
import { metricsCatalogFromBusiness, withExType } from '../shared/utils/business-shapes.ts'
import { businessErrorCode } from '../app/utils/business-error.ts'
import { groupThousands } from '../shared/utils/number-format.ts'

Object.assign(globalThis, { groupThousands, businessErrorCode })
const { oversoldMessage } = await import('../app/composables/holdings/holdings-model.ts')

// 除權息：息／權／權息各一筆；兩個日期都沒有就原樣
assert.deepEqual(withExType({ symbol: '2330', exDividendDate: '2026-09-16' }), [{ symbol: '2330', exDividendDate: '2026-09-16', exDate: '2026-09-16', exType: '息' }])
assert.deepEqual(withExType({ symbol: '6505', exRightsDate: '2026-08-01' }), [{ symbol: '6505', exRightsDate: '2026-08-01', exDate: '2026-08-01', exType: '權' }])
assert.equal(withExType({ exDividendDate: '2026-07-10', exRightsDate: '2026-07-10' })[0].exType, '權息')
const bare = { symbol: '2330' }
assert.deepEqual(withExType(bare), [bare])
// 權息兩個日期不同天：拆成兩筆，除息那筆沒有配股、除權那筆沒有現金（2026-11-16，原本除權日被吃掉）
const split = withExType({ symbol: '1234', exDividendDate: '2026-07-10', exRightsDate: '2026-08-05', cashDividend: 1.5, paymentDate: '2026-08-01', stockDividendRatio: 0.05, stockDividendDistributionDate: '2026-09-01' })
assert.deepEqual(split.map(row => [row.exDate, row.exType, row.cashDividend, row.paymentDate, row.stockDividendRatio, row.stockDividendDistributionDate]), [
  ['2026-07-10', '息', 1.5, '2026-08-01', null, null],
  ['2026-08-05', '權', null, null, 0.05, '2026-09-01']
])
assert.equal('stockShares' in split[0], false, '沒有的欄位不加')

// 純現增不是股利（2026-11-25）：只有除權日的整筆拿掉；同一天有現金股利的留成一筆息，現增欄位清掉
const rights = { symbol: '2414', exRightsDate: '2026-11-06', exRightsComponents: ['cashCapitalIncrease'], subscriptionPricePerShare: 46, stockHoldingRatio: 98.927, capitalIncreaseShares: 20000000 }
assert.deepEqual(withExType(rights), [])
const cashAndRights = withExType({ ...rights, symbol: '7899', exDividendDate: '2026-11-06', cashDividend: 0.94 })
assert.deepEqual(cashAndRights.map(row => [row.exDate, row.exType, row.cashDividend, row.exRightsDate, row.stockHoldingRatio, row.exRightsComponents]), [['2026-11-06', '息', 0.94, null, null, null]])
const cashThenRights = withExType({ ...rights, exDividendDate: '2026-10-01', cashDividend: 0.4 })
assert.deepEqual(cashThenRights.map(row => [row.exDate, row.exType]), [['2026-10-01', '息']])
// 配股又現增、看不出來的照舊是權
assert.equal(withExType({ ...rights, exRightsComponents: ['stockDividend', 'cashCapitalIncrease'], stockDividendRatio: 0.08 })[0].exType, '權')
assert.equal(withExType({ ...rights, exRightsComponents: null }).length, 1)

// 型錄：業務中台的名字換成篩選器用的那組
const catalog = { categories: [{ categoryKey: 'profitability', categoryDisplayName: '獲利能力', sort: 1, metrics: [{ metricCode: 'roe', name: 'ROE', unit: '%', fields: [{ timeframe: 'TTM', unit: '%' }] }] }] }
assert.deepEqual(metricsCatalogFromBusiness(catalog), {
  categories: [{ key: 'profitability', name: '獲利能力', sort: 1, metrics: [{ key: 'roe', path: 'roe', name: 'ROE', unit: '%', fields: [{ key: 'TTM', name: 'TTM', period: 'TTM', unit: '%' }] }] }]
})

// 錯誤（app/utils/business-error.ts、holdings-model.ts）：上游的說明不進提示也不解析（2026-12-25），只看代碼與各自的欄位。超賣暫時兩種都收：
// 有 tradeDate、heldQuantity 讀欄位，還沒有的時候從英文說明讀，都沒有就只說超過
const problem = (status, detail, code, extra = {}) => ({ statusCode: status, data: { type: `tag:oingg.com,2026:${code}`, title: 'Bad Gateway', status, detail, code, ...extra } })
assert.equal(oversoldMessage(problem(409, '賣出超過當時持有', 'ledger_oversold', { tradeDate: '2026-10-05', heldQuantity: 1300 })), '這筆賣出會超過當時持有的股數：2026-10-05 當時持有 1,300 股。')
assert.equal(oversoldMessage(problem(409, 'Selling 500 shares of "2330" on 2026-10-05 would exceed the 300 you hold at that point', 'ledger_oversold')), '這筆賣出會超過當時持有的股數：2026-10-05 當時持有 300 股。')
assert.equal(oversoldMessage(problem(409, '賣出超過當時持有', 'ledger_oversold')), '這筆賣出會超過當時持有的股數。')
assert.equal(businessErrorCode(problem(409, '', 'LEDGER_OVERSOLD')), 'ledger_oversold')
// 沒有回應內容的失敗（斷線、不是物件的錯誤）不丟例外
for (const failure of [new Error('fetch failed'), { data: 'Bad Gateway' }, 'x', null, undefined]) {
  assert.equal(businessErrorCode(failure), null)
}

console.log('business-shapes: ok')
