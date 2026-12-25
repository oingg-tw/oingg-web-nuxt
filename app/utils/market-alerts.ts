// 全市場的注意股票與處置股票（2026-11-24，使用者「做一頁」；數據中台 /market/attention-stocks、/market/disposed-stocks，業務中台轉發）。
// 處置的依公告日排，處置期間結束的也在裡面。櫃買的處置列沒有「第幾次處置」（null）
export interface AttentionStock {
  symbol: string
  companyName: string | null
  market: string
  tradeDate: string
  reason: string
  close: number | null
  sixDayChangePct: number | null
}

export interface DisposedStock {
  symbol: string
  companyName: string | null
  market: string
  announcementDate: string
  reason: string | null
  dispositionStartDate: string
  dispositionEndDate: string
  dispositionMeasures: string | null
}

export const MARKET_LIST_LIMIT = 50

// 上市、上櫃分開讀，各最近 50 筆（market 參數，2026-11-24 數據中台）：不帶的話兩所合併後又截回 50 筆，同一天上市排前面，DEV 上 11-23 的
// 上櫃注意股票整批被截掉。每一份只留那一所的列：上游還沒認得 market 時兩份都是合併的清單，這樣合起來也不會重複。新到舊，同一天上市在前
export const ALERT_MARKETS = ['sii', 'otc'] as const
export interface MarketList<T> { market: string; items: T[] }
export function mergeMarkets<T extends { market: string }>(lists: MarketList<T>[], dateOf: (item: T) => string): T[] {
  return lists.flatMap(list => list.items.filter(item => item.market === list.market)).sort((a, b) => dateOf(b).localeCompare(dateOf(a)))
}

// 處置期間還沒結束的（結束日 ≥ 今天）：處置中的在前、將處置的在後，各自照開始日
export function liveDispositions(items: DisposedStock[], today: string): (DisposedStock & { upcoming: boolean })[] {
  return items
    .filter(item => item.dispositionEndDate >= today)
    .map(item => ({ ...item, upcoming: item.dispositionStartDate > today }))
    .sort((a, b) => Number(a.upcoming) - Number(b.upcoming) || a.dispositionStartDate.localeCompare(b.dispositionStartDate) || a.symbol.localeCompare(b.symbol))
}

export function dispositionAnswer(live: { upcoming: boolean }[]): string {
  const upcoming = live.filter(item => item.upcoming).length
  const active = live.length - upcoming
  if (!live.length) return '目前沒有處置中的股票。'
  return `目前有 ${active} 檔處置中${upcoming ? `、${upcoming} 檔即將處置` : ''}。`
}

// 注意股票：最近一天列了幾檔。有一份讀滿 50 筆而且全是最近那一天時，那一天可能還有沒列到的，只能說「至少」
export function attentionAnswer(lists: MarketList<AttentionStock>[]): string {
  const items = mergeMarkets(lists, item => item.tradeDate)
  const latest = items[0]?.tradeDate
  if (!latest) return '最近沒有注意股票。'
  const count = items.filter(item => item.tradeDate === latest).length
  const cut = lists.some(list => list.items.length >= MARKET_LIST_LIMIT && list.items.every(item => item.tradeDate === latest))
  return `${latest} ${cut ? '至少' : ''}有 ${count} 檔被列為注意股票。`
}

// 注意股票的原因（2026-12-22，使用者的表格設計：甲，一項原因一行）：交易所把好幾項接成一段，每一項的句尾寫「﹝第幾款﹞」
//（上櫃是半形的「(第一款)」，第十三款左全形右半形）。照款拆開、款號放前面，文字照原文，只去掉接下一項的「且」「另」。拆不乾淨（後面還有字：證交所把
// 太長的原文截斷，留下半句）就整段照列。櫃買拿 2011 年以來 37,621 筆跑過，37,542 筆拆得乾淨、其餘整段照列
const CLAUSE = /(.+?)[﹝（(](第[一二三四五六七八九十]+款)[﹞）)][。，,]?/g
export function attentionReasons(reason: string): { clause: string | null; text: string }[] {
  const rest = reason.replace(CLAUSE, '').trim()
  const items = [...reason.matchAll(CLAUSE)].map(([, text, clause]) => ({ clause: clause!, text: text!.trim().replace(/^(?:且|另)(?=\d|最近|當日)/, '') }))
  return items.length && !rest ? items : [{ clause: null, text: reason }]
}

// 鉅額交易（2026-12-06，使用者選「要，先做市場頁」；數據中台 /market/block-trades，業務中台轉發）：上市取自證交所的開放資料、上櫃取自
// 櫃買 OpenAPI。tradeDate 是兩所都收完的最新一天，所以清單不會只有一所的半天；coverage 是各所收完的最新一天，null＝那一所還沒開始收
export interface BlockTrade {
  symbol: string
  companyName: string | null
  market: string
  tradeType: string
  tradePrice: number
  volume: number
  turnoverNtd: number
}
export interface BlockTrades {
  tradeDate: string | null
  coverage: Record<(typeof ALERT_MARKETS)[number], string | null>
  entries: BlockTrade[]
}
export const BLOCK_TRADE_TYPES: Record<string, string> = { paired: '配對交易', non_paired: '逐筆交易' }
const MARKET_NAMES = { sii: '上市', otc: '上櫃' } as const

// 「上櫃那天沒有鉅額交易」不用說明；「上櫃還沒開始收」要寫出來，讀者才不會以為上櫃沒有成交
export function blockTradesAnswer({ tradeDate, coverage, entries: items }: BlockTrades): string {
  if (!tradeDate) return '目前還沒有鉅額交易的資料。'
  const covered = ALERT_MARKETS.filter(market => coverage[market])
  const missing = ALERT_MARKETS.filter(market => !coverage[market]).map(market => `${MARKET_NAMES[market]}還沒有資料。`).join('')
  const both = covered.length === ALERT_MARKETS.length
  if (!items.length) return `${tradeDate} ${both ? '上市櫃都' : MARKET_NAMES[covered[0]!]}沒有鉅額交易。${missing}`
  const count = (market: string) => items.filter(item => item.market === market).length
  const counts = both ? `有上市 ${count('sii')} 筆、上櫃 ${count('otc')} 筆` : `${MARKET_NAMES[covered[0]!]}有 ${items.length} 筆`
  const total = formatMoney(items.reduce((sum, item) => sum + item.turnoverNtd, 0))
  const top = items.slice(0, 2).map(item => `${item.companyName ?? item.symbol} ${formatMoney(item.turnoverNtd)}`).join('、')
  return `${tradeDate} ${counts}鉅額交易，合計 ${total}；金額最大的是${top}。${missing}`
}
