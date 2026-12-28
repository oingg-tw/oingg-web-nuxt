// 股價歷史裡「不是漲跌、是股數變了」的跳動（2026-10-12，使用者：「5314 的股價歷史好像不太對」）。上游的日線是沒有還原的原始成交價，
// 遇到減資、面額變更、除權會斷崖——5314：2022-12 減資 ×4.16、2025-03 面額 10 元改 0.5 元 ×0.055、2026-08-14 除權 ×0.26。
// 所以把斷點找出來告訴讀者，不自己猜還原比例。上游後來給的還原收盤價（adjustedClose，2026-10-22）連現金股利都還原了（2330 2016-01-04 的
// 139.5 變 104.613），不是讀者記得的成交價，月營收的圖照舊畫原始收盤；只還原股數變動的收盤價上游沒有做
//
// 判斷：台股上市櫃每日漲跌幅上限 10%，相鄰兩個有成交的交易日收盤差超過 12% 就不是一般漲跌（留 2% 給四捨五入與
// 參考價調整）。上市（櫃）頭 5 個交易日沒有漲跌幅限制，所以序列的前 5 筆不判。興櫃沒有漲跌幅限制，呼叫端只給上市櫃用。
// 大額現金股利的除息日也會被抓到（2026-10-12 抽 30 檔：2603 長榮 2022-06／2023-06 的除息跌幅超過 12%——漲跌幅限制是對除息後的
// 參考價算的）。那也是「不是漲跌」的跳動，所以頁面的說法是「減資、面額變更或除權息」。30 檔裡 15 檔有至少一個月被標出。
// ponytail: 只抓得到「跳動」，說不出是哪一種、比例多少；上游給了只還原股數變動的收盤價，這支就可以刪掉。
const LIMIT = 1.12
const UNLIMITED_FIRST_DAYS = 5

// 無成交日的收盤價是 0 或 null，不是當天真的跌到零（2026-09-27，業務中台 抽查 51 檔有 4 檔出現，1538 最近
// 六個交易日有五天是 0）。只成交零股或鉅額的日子也是：量大於 0，開高低收全是 null（2026-11-05，2235 11-04 只有 212 股）。
// 上游的 quote（GET /stocks/:symbol）會跳過這種日子，daily-price-history 不會。
//
// 消費者都會被它毀掉，後面兩個最嚴重：
//   * 月營收頁的月均價 → 平均被 0 拉低
//   * 填息判斷 → computeDividendFills 逐日走這個序列，一天 0 會讓它斷定「除息後股價從沒回到原點」
//   * 摘要卡的漲跌 → 沒成交那天拿來相減，股價像是歸零（−100%）或寫 NaN%（latestCloseChange）
//
// 所以濾在取值的地方，不是濾在畫圖的地方：畫圖只是其中一個消費者，而錯誤的填息結論會被寫成文字。
export const isRealClose = (entry: { close: number | null | undefined }): boolean =>
  typeof entry.close === 'number' && Number.isFinite(entry.close) && entry.close > 0

// 最後一個有成交的交易日的漲跌（四種摘要卡）；entries 由舊到新。讀上游對交易所參考價算的 priceChange。沒有的（興櫃沒有參考價）跟前一個有成交的
// 交易日比，前一天用還原收盤價：換面額、減資、除權息那天跟原始收盤價比，會寫成大跌（2026-12-29：6870 換面額，寫成 −77.50%，實際 −10.15%）
export interface CloseChangeDay { close: number | null | undefined; adjustedClose?: number | null; priceChange?: number | null; priceChangeRate?: number | null }

export function latestCloseChange(entries: CloseChangeDay[]): { amount: number; percent: number } | null {
  const days = entries.filter(isRealClose)
  const latest = days.at(-1)
  if (!latest) return null
  if (latest.priceChange != null && latest.priceChangeRate != null) return { amount: latest.priceChange, percent: latest.priceChangeRate }
  const previous = days.at(-2)
  if (!previous) return null
  const base = previous.adjustedClose ?? previous.close as number
  const amount = (latest.close as number) - base
  return { amount, percent: (amount / base) * 100 }
}

// 相鄰兩個有成交的交易日，收盤的變化超過漲跌幅限制能解釋的範圍（填息計算用，2026-10-18）
export const isPriceBreak = (previous: number, current: number) => current / previous > LIMIT || current / previous < 1 / LIMIT

// entries 由舊到新、只含有成交的日子；回傳發生跳動的月份（'YYYY-MM'），由舊到新、不重複
export function priceBreakMonths(entries: { tradeDate: string; close: number }[]): string[] {
  const months: string[] = []
  for (let i = Math.max(1, UNLIMITED_FIRST_DAYS); i < entries.length; i += 1) {
    const ratio = entries[i]!.close / entries[i - 1]!.close
    if (ratio > LIMIT || ratio < 1 / LIMIT) {
      const month = entries[i]!.tradeDate.slice(0, 7)
      if (months.at(-1) !== month) months.push(month)
    }
  }
  return months
}
