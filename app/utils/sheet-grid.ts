// 表格列的匯出與排序（2026-10-17 從試算表 SharedSheetGrid 開始；試算表與 /holdings/columns 2026-12-21 刪了，使用者：「我已經決定把EXCEL搬動到網站，
// 完全值得一個全新的專案」）。剩下兩件別處在用的：匯出 CSV（持股明細）與依一欄排序（持股表格）。
//
// 零 import：scripts/check-sheet-grid.mjs 直接載入。

export type SheetCopyValue = string | number | null

// 逗號分隔、\r\n 換列（Excel 自己存出來就是這樣）。有逗號、換行或雙引號的字串照 RFC 4180 用雙引號包起來、裡面的雙引號寫
// 兩次，Excel 讀進來才不會被拆成好幾格
// 畫面上的負號是減號「−」（minusSign），試算表只認連字號「-」：匯出時換回來，打開才是數字
const asciiMinus = (text: string) => text.replace(/−(?=\d)/g, '-')

// 匯出檔（2026-12-08 持股明細匯出 CSV）；Excel 要 BOM 才認得是 UTF-8，由 downloadCsv 加
export function toCsv(matrix: SheetCopyValue[][]): string {
  const cell = (value: SheetCopyValue) => {
    if (value === null) return ''
    const text = asciiMinus(String(value))
    return /[,\n\r"]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }
  return matrix.map(row => row.map(cell).join(',')).join('\r\n')
}

// 下載成 CSV（持股明細的匯出、刪除帳號前的交易紀錄）：檔案在瀏覽器裡產生，不經過伺服器
export function downloadCsv(name: string, matrix: SheetCopyValue[][]) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${toCsv(matrix)}`], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: `${name}.csv` })
  document.body.append(link)
  link.click()
  link.remove()
  // 太早收回網址，有的瀏覽器還沒開始下載（FileSaver 的做法：等 40 秒）
  setTimeout(() => URL.revokeObjectURL(url), 40_000)
}

// 依一欄排序：持股表格（HoldingsSymbolTable）與持股明細的排序共用。沒有值（null）一律排最後、
// 同值照原本的順序；數字比大小，其他照中文排序
export function sortRowsBy<R>(rows: readonly R[], value: (row: R) => number | string | null, order: 'ascending' | 'descending'): R[] {
  const direction = order === 'ascending' ? 1 : -1
  return rows
    .map((row, index) => ({ row, index, value: value(row) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) return a.value === b.value ? a.index - b.index : a.value === null ? 1 : -1
      const diff = typeof a.value === 'number' && typeof b.value === 'number' ? a.value - b.value : String(a.value).localeCompare(String(b.value), 'zh-Hant')
      return diff === 0 ? a.index - b.index : diff * direction
    })
    .map(item => item.row)
}
