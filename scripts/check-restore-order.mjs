// 刪除後按「復原」放回原位（app/utils/restore-order.ts，2026-12-10）：觀察清單的一檔、一組清單、一個持股帳戶。
// 兩個提示不照順序復原也放回原本的位置。Run: node scripts/check-restore-order.mjs
import assert from 'node:assert/strict'
import { restoreBefore } from '../app/utils/restore-order.ts'

const same = (a, b) => a === b
// 刪除當下排在它後面的那幾個
const followersOf = (list, item) => list.slice(list.indexOf(item) + 1)
function remove(list, item) {
  return { list: list.filter(each => each !== item), followers: followersOf(list, item) }
}

// 先刪 A 再刪 B：先復原 A 再復原 B、先復原 B 再復原 A，都回到原本的順序（照刪除當下的 index 放，第一種 B 會跑到 4 前面）
const start = ['0', '1', 'A', '3', '4', 'B', '6']
const a = remove(start, 'A')
const b = remove(a.list, 'B')
assert.deepEqual(restoreBefore(restoreBefore(b.list, 'A', a.followers, same), 'B', b.followers, same), start)
const bFirst = restoreBefore(b.list, 'B', b.followers, same)
assert.deepEqual(restoreBefore(bFirst, 'A', a.followers, same), start)

// 刪的是最後一個、或排在後面的都不在了：放最後
assert.deepEqual(restoreBefore(['0', '1'], '2', [], same), ['0', '1', '2'])
assert.deepEqual(restoreBefore(['0'], '1', ['2', '3'], same), ['0', '1'])

// 觀察清單：全部清單的項目在同一個陣列（後來加的接在最後），同一組裡的先後要對；比代號不比物件（樂觀加入的那一筆拿到回應後換了物件）
const item = (watchlistId, symbol) => ({ watchlistId, symbol })
const sameItem = (x, y) => x.watchlistId === y.watchlistId && x.symbol === y.symbol
const items = [item('L1', '2330'), item('L1', '2317'), item('L1', '2454'), item('L2', '0050'), item('L1', '00878')]
const first = remove(items, items[1])
const second = remove(first.list, items[2])
const back = restoreBefore(restoreBefore(second.list, items[1], first.followers, sameItem), items[2], second.followers, sameItem)
assert.deepEqual(back.filter(each => each.watchlistId === 'L1').map(each => each.symbol), ['2330', '2317', '2454', '00878'])
const replaced = [items[0], { ...items[2] }]
assert.deepEqual(restoreBefore(replaced, items[1], [items[2]], sameItem).map(each => each.symbol), ['2330', '2317', '2454'])

console.log('check-restore-order: ok')
