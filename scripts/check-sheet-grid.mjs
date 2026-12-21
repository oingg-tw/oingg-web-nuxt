// 匯出 CSV 與依一欄排序（app/utils/sheet-grid.ts）的檢查。純邏輯，不連網、不開瀏覽器。
//
// Run: node scripts/check-sheet-grid.mjs
import { sortRowsBy, toCsv } from '../app/utils/sheet-grid.ts'

let failures = 0
const assert = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

console.log('依一欄排序')
const sample = [{ id: 'a', v: 3 }, { id: 'b', v: null }, { id: 'c', v: 1 }, { id: 'd', v: 3 }, { id: 'e', v: 2 }]
assert(same(sortRowsBy(sample, row => row.v, 'descending').map(row => row.id), ['a', 'd', 'e', 'c', 'b']), '由大到小、同值照原順序、沒有值排最後')
assert(same(sortRowsBy(sample, row => row.v, 'ascending').map(row => row.id), ['c', 'e', 'a', 'd', 'b']), '由小到大、沒有值照樣排最後')
assert(same(sortRowsBy([{ s: '2330' }, { s: '0056' }, { s: '1216' }], row => row.s, 'ascending').map(row => row.s), ['0056', '1216', '2330']), '代號照字串排')
assert(sample.map(row => row.id).join('') === 'abcde', '不動原陣列')

console.log('匯出 CSV')
// CSV：逗號、引號、換行要包引號，減號換回連字號，空值是空格子（持股明細匯出）
assert(toCsv([['代號', '名稱'], ['2330', '台積電, 晶圓'], [-1.5, null, 'say "hi"'], ['−3.2']]) === '代號,名稱\r\n2330,"台積電, 晶圓"\r\n-1.5,,"say ""hi"""\r\n-3.2', 'CSV：逗號、引號、換行包引號，減號換回連字號，空值是空格子')

console.log(failures ? `\n${failures} FAILED` : '\nALL PASS')
process.exit(failures ? 1 : 0)
