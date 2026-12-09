// 觀察清單從檔案匯入（2026-12-09，使用者：「觀察清單 希望可以做匯入功能 自動抓檔案的證券代碼」，選了建一組新清單、CSV 和文字檔）。
// 檔案只在瀏覽器裡讀，送出的只有找到的代號（業務中台 POST /watchlists 整批建，一次最多 200 檔）。

// 業務中台一次最多收 200 檔（POST /watchlists 的 symbols）
export const WATCHLIST_IMPORT_MAX = 200
// 讀進記憶體前先擋：自選股、代號清單不會到 1 MB，太大的多半選錯檔（手機一次讀整個大檔會卡）
export const WATCHLIST_IMPORT_MAX_BYTES = 1024 * 1024

// 文字檔的編碼：有 BOM 照 BOM（Excel 另存「Unicode 文字」是 UTF-16LE），沒有就當 UTF-8。券商常用的 Big5 照 UTF-8 讀，中文會亂掉，
// 但代號是英數字、兩種編碼一樣，不影響找代號；畫面上的名稱是網站自己的公司清單，不讀檔案裡的
export function decodeTextFile(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  return new TextDecoder('utf-8').decode(bytes)
}

const CELL_SPLIT = /[,\t;]/
const TOKEN_SPLIT = /[^0-9A-Z]+/
// 像代號、但全市場沒有的（下市、打錯）：數字開頭、4～6 碼，列出來給讀者看；價格、日期這類不列
const CODE_LIKE = /^\d[0-9A-Z]{3,5}$/

// 找檔案裡的證券代碼：只認 known（全市場的代號，大寫），照第一次出現的順序、去掉重複。
// 表格（一半以上的列有兩格以上）只讀「對到最多代號的那一欄」：券商匯出的自選股還有價格、成交量，1101 這種價格會撞到台泥的代號。
// 每一格取第一段英數字，所以「2330 台積電」「2330.TW」「="00878"」都讀得到。一行一個代號、或一行貼一串代號的文字檔，每一段英數字都比對
export function securityCodesIn(text: string, known: ReadonlySet<string>): { codes: string[], unknown: string[] } {
  const lines = text.toUpperCase().split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const rows = lines.map(line => line.split(CELL_SPLIT).map(cell => cell.split(TOKEN_SPLIT).find(Boolean) ?? ''))
  const tabular = rows.filter(row => row.length > 1).length * 2 > rows.length
  let tokens: string[]
  if (tabular) {
    const width = Math.max(...rows.map(row => row.length))
    const hits = Array.from({ length: width }, (_, column) => rows.filter(row => known.has(row[column] ?? '')).length)
    const column = hits.indexOf(Math.max(...hits))
    tokens = rows.map(row => row[column] ?? '')
  } else {
    tokens = lines.flatMap(line => line.split(TOKEN_SPLIT))
  }
  return {
    codes: [...new Set(tokens.filter(token => known.has(token)))],
    unknown: [...new Set(tokens.filter(token => !known.has(token) && CODE_LIKE.test(token)))]
  }
}

// 清單名稱預設用檔名：去掉副檔名，最多 20 字（業務中台的清單名稱上限）
export const listNameFromFile = (fileName: string): string => fileName.replace(/\.[^.]+$/, '').trim().slice(0, 20) || '匯入的清單'
