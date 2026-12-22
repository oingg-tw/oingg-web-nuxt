// 勾選清單第二層的規則（app/utils/option-groups.ts）：`node scripts/check-option-groups.mjs`
import assert from 'node:assert/strict'
import { collapseOptionValues, expandOptionValues } from '../app/utils/option-groups.ts'

const options = [{ value: '16' }, { value: '17' }, { value: '17-a', parent: '17' }, { value: '17-b', parent: '17' }, { value: '17-c', parent: '17' }]
// 照畫面上那樣按一下：展開目前存的值，換一個勾，再收起來
const press = (stored, value) => {
  const before = expandOptionValues(options, stored)
  return collapseOptionValues(options, before.includes(value) ? before.filter(item => item !== value) : [...before, value], before)
}
assert.deepEqual(expandOptionValues(options, ['17', '16']), ['17', '17-a', '17-b', '17-c', '16'])
assert.deepEqual(press([], '17'), ['17'])
assert.deepEqual(press(['17'], '17'), [])
assert.deepEqual(press([], '17-b'), ['17-b'])
// 全勾的時候拿掉一個，剩下的留著；再勾回去又是整組
assert.deepEqual(press(['17'], '17-b'), ['17-a', '17-c'])
assert.deepEqual(press(['17-a', '17-c'], '17-b'), ['17'])
// 只勾一部分時按上一層是整組；別的類股不受影響
assert.deepEqual(press(['16', '17-a'], '17'), ['16', '17'])
assert.deepEqual(press(['17-a'], '16'), ['17-a', '16'])
console.log('check-option-groups: ok')
