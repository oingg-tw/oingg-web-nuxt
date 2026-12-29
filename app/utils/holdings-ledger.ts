import type { Transaction } from '~/composables/holdings/holdings-model'

// 交易紀錄的一筆怎麼稱呼（HoldingsLedger 與編輯視窗的「刪除這一筆」共用）。
// 系統記的：業務中台依除權息行事曆與減資、分割公告即時算的虛擬列，不能改也不能刪。減資與分割都是 REDUCE，股數寫前 → 後、沒有成交價
export const isSystemEntry = (transaction: Transaction): boolean => transaction.source === 'stock-dividend' || transaction.action === 'REDUCE'

// kind 是開放列舉，沒看過的就寫「分割」
const SPLIT_WORDS: Record<string, string> = { par_value_change: '面額變更', etf_split: '分割', etf_reverse_split: '反分割' }
export function ledgerWord(transaction: Transaction): string {
  if (transaction.source === 'split-event') return SPLIT_WORDS[transaction.splitEvent?.kind ?? ''] ?? '分割'
  if (transaction.action === 'REDUCE') return '減資'
  if (transaction.source === 'stock-dividend') return '配股'
  // 匯入時補的期初部位是一筆買進，但對使用者來說是「原本就持有的」：source "opening"（舊流程），或 externalRef 以 |pre 結尾
  //（broker-trade-csv.ts 的 preWindowLots）。只決定顯示文字，不影響計算
  if (transaction.source === 'opening' || transaction.externalRef?.endsWith('|pre')) return '期初部位'
  if (transaction.costUnknown) return '取得'
  return transaction.action === 'BUY' ? '買進' : '賣出'
}

// 「2024-11-05 買進 兆豐金 2886 4,000 股」：按鈕念出來的名稱、復原提示
export const ledgerEntryLabel = (transaction: Transaction, symbolLabel: string): string => `${transaction.tradeDate} ${ledgerWord(transaction)} ${symbolLabel} ${groupThousands(transaction.quantity)} 股`

// 系統記的那一筆，說明圖示裡寫的
export const systemEntryNotes = (transaction: Transaction): string[] =>
  [transaction.note ? `${transaction.note}。` : '', transaction.source === 'stock-dividend' ? '系統自動記的，沒有買進成本。' : '系統自動記的。'].filter(Boolean)

// 刪除帳號前下載的交易紀錄：你記的、匯入的、系統記的都在，一筆一列。成交價不知道的（成本不明、系統記的）留空白，不寫 0
export const ledgerCsv = (transactions: readonly Transaction[], accounts: ReadonlyMap<string, string>, names: ReadonlyMap<string, string>): (string | number | null)[][] => [
  ['成交日', '帳戶', '代號', '名稱', '項目', '股數', '每股價格（元）', '手續費（元）', '交易稅（元）', '備註', '委託書號'],
  ...transactions.map((entry) => {
    const priced = !entry.costUnknown && !isSystemEntry(entry)
    const order = entry.externalRef?.endsWith('|pre') ? null : entry.externalRef?.split('|')[1]
    return [entry.tradeDate, accounts.get(entry.portfolioId) ?? null, entry.symbol, names.get(entry.symbol) ?? null, ledgerWord(entry), entry.quantity,
      priced ? entry.price : null, priced ? entry.fee : null, priced ? entry.tax : null, entry.note, order ?? null]
  })
]
