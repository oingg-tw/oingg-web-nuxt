// 觀察清單從檔案匯入找代碼（app/utils/watchlist-import.ts，2026-12-09）：券商匯出的表格只讀代號那一欄、一行一個或一行一串都讀得到、
// 對不到的代號列出來、UTF-16 檔讀得懂。Run: node scripts/check-watchlist-import.mjs
import assert from 'node:assert/strict'
import { decodeTextFile, listNameFromFile, securityCodesIn } from '../app/utils/watchlist-import.ts'

const known = new Set(['2330', '2317', '0050', '00878', '2881A', '01001T', '1101', '2454'])

// 券商匯出的自選股：表頭、代號、名稱、價格（1101 是價格，不是台泥）、成交量；9999 像代號但對不到
const broker = ['代號,名稱,成交價,成交量', '2330,台積電,1050,30000', '2317,鴻海,1101,52000', '00878,國泰永續高股息,22.5,81000', '9999,已下市,10,0'].join('\r\n')
assert.deepEqual(securityCodesIn(broker, known), { codes: ['2330', '2317', '00878'], unknown: ['9999'] })

// 代號那一欄不在最前面、Excel 為了留住 0 寫成 ="00878"、Yahoo 的 2330.TW、一格裡代號接名稱
assert.deepEqual(securityCodesIn('名稱\t代號\n台積電\t2330.TW\n國泰永續高股息\t="00878"\n富邦特\t2881a 富邦特', known).codes, ['2330', '00878', '2881A'])

// 一行一個代號（大小寫不分、重複只算一次）與一行貼一串
assert.deepEqual(securityCodesIn('2330\n0050\n01001t\n2330\n', known).codes, ['2330', '0050', '01001T'])
assert.deepEqual(securityCodesIn('2330 2454、0050 / 00878', known).codes, ['2330', '2454', '0050', '00878'])

// 找不到任何代號
assert.deepEqual(securityCodesIn('名稱,備註\n台積電,很好', known), { codes: [], unknown: [] })

// Excel 另存「Unicode 文字」：UTF-16LE 加 BOM
const utf16 = Uint8Array.from([0xff, 0xfe, ...[...'2330\t台積電\n0050\t元大台灣50'].flatMap(char => [char.charCodeAt(0) & 0xff, char.charCodeAt(0) >> 8])])
assert.deepEqual(securityCodesIn(decodeTextFile(utf16), known).codes, ['2330', '0050'])
assert.equal(decodeTextFile(new TextEncoder().encode('2330')), '2330')

assert.equal(listNameFromFile('我的自選股.csv'), '我的自選股')
assert.equal(listNameFromFile('.csv'), '匯入的清單')
assert.equal(listNameFromFile('一二三四五六七八九十一二三四五六七八九十多出來.txt').length, 20)

console.log('check-watchlist-import: ok')
