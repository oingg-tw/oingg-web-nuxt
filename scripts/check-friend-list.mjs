// 「傳給朋友」的文字（app/utils/friend-list.ts）。Run: node scripts/check-friend-list.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { friendListText } from '../app/utils/friend-list.ts'

const items = [{ code: '2330', name: '台積電' }, { code: '00878', name: '國泰永續高股息' }, { code: '2317', name: '鴻海' }, { code: '2881A', name: '富邦特' }]
const text = friendListText('我的觀察清單', items, '2026-12-22', 'https://example.com')
assert.equal(text, '我的觀察清單（2026/12/22）\n00878 國泰永續高股息\n2317 鴻海\n2330 台積電\n2881A 富邦特\n\n整理工具：安盈選股 https://example.com')
// 不改呼叫端的順序，也不帶多出來的欄位（占比、報酬率）
assert.equal(items[0].code, '2330')
assert.ok(!friendListText('我的持股', [{ code: '2330', name: '台積電', weight: 0.4, returnPct: 12 }], '2026-12-22', 'https://example.com').includes('0.4'))
console.log('check-friend-list: ok')
