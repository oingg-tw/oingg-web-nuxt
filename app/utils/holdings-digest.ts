import type { HoldingDividendEvent } from '~/composables/holdings/holdings-model'
import type { PayingCapitalIncrease } from '~/utils/capital-increases'
import type { InsiderShares } from '~/utils/insider-transfers'

// 今日摘要（持股每日摘要，/today，2026-11-30；設計 https://claude.ai/artifact/TJ3RcSQYGqyM6cf3GKbiPy）。資料是業務中台的 GET /holdings/digest
//（3ed0739，合約 HoldingDigest）：每一塊各自成敗，陣列是 null 時看 nullReason。第一版有今天入帳的股利、下一個交易日的除權息與增資繳款、
// 這個月入帳的股利、觀察清單的河流圖位置；第二版（67806cc，數據中台的 POST /stocks/events）加重大訊息、月營收、注意股、處置股、股東會與
// 觀察清單的事件，觀察清單排除已持有的；第三版（cb063c9，2026-12-15）加內部人申報轉讓。這支只把回應寫成畫面的字，不算日期、不算金額：今天、
// 前後一個交易日、入帳日、範圍都照業務中台。被 scripts/check-holdings-digest.mjs 直接 import，網站裡自動匯入的（groupThousands、formatMoney、
// withExType、EX_TYPE_LABELS、RIVER_ZONE_NAMES、monthDay、shortDayLabel、negativeEventLabel、taipeiMinute、securityPath、增資與內部人申報那幾支）由它掛在 globalThis

// 股利每一筆同 GET /holdings/dividends（除權息日還沒拆成 exDate／exType）
export type DigestDividend = Omit<HoldingDividendEvent, 'exDate' | 'exType'> & { exDividendDate: string | null; exRightsDate: string | null }
export interface DigestRiverBand {
  symbol: string
  // peRatioRiverBand.5Y_1D：0 破底、1 底層
  peRatioRiverBand: number
  knowledgeDate: string | null
  // 河流圖本益比（數據中台 riverPeRatio，2026-11-30）：河道判斷層級用的那個比值（收盤 ÷ 當天生效的近四季 EPS），跟位置永遠對得上；即時本益比的分母不同。
  // 收盤批次寫值之前是 null：沒有就只寫位置
  riverPeRatio: number | null
}
// 公告類四種（業務中台照轉數據中台的 POST /stocks/events，每一類是「資料到哪一天」加 entries；取不到時那一類是 null）
export interface DigestAnnouncements {
  // 負面事件分類到哪一刻（ISO、UTC），同個股重大訊息
  classifiedThrough: string | null
  entries: { symbol: string; announcementDate: string; announcedAt: string | null; subject: string | null; negativeEvent: string | null }[]
}
export interface DigestRevenues {
  latestFirstSeenDate: string | null
  latestGeneratedDate: string | null
  // 營收千元；年增率 %（去年同月 ≤ 0 是 null）
  entries: { symbol: string; yearMonth: string; currentMonthRevenue: number | null; yoyChangePct: number | null; firstSeenDate: string | null; generatedDate: string | null }[]
}
export interface DigestAttention { latestListDate: string | null; entries: { symbol: string; tradeDate: string; reason: string | null }[] }
// status：active 處置中、upcoming 還沒開始（已結束的不列），新值照樣放行
export interface DigestDisposition { latestListDate: string | null; entries: { symbol: string; startDate: string; endDate: string; status: string }[] }
// 一位申報人一列；公開觀測站平日中午才有前一個工作日的申報，所以早上的申報日會比前一個交易日早
export interface DigestInsiderTransfers {
  latestDeclarationDate: string | null
  entries: { symbol: string; declarationDate: string; declarantRole: string; transferMethod: string; plannedTransferShares: InsiderShares; transferStartDate: string | null; transferEndDate: string | null }[]
}
export interface DigestMeetings { latestGeneratedDate: string | null; entries: { symbol: string; meetingDate: string; meetingType: string }[] }
export interface DigestStockEvents {
  materialAnnouncements?: DigestAnnouncements | null
  monthlyRevenues?: DigestRevenues | null
  attentionStocks?: DigestAttention | null
  dispositionStocks?: DigestDisposition | null
  insiderTransfers?: DigestInsiderTransfers | null
  nullReason: string | null
}
export interface HoldingDigest {
  asOfDate: string
  previousTradeDate: string | null
  nextTradeDate: string | null
  holdings: {
    symbolCount: number | null
    recentEvents: DigestStockEvents & { dividends: DigestDividend[] | null }
    nextTradeDateEvents: { dividends: DigestDividend[] | null; capitalIncreases: PayingCapitalIncrease[] | null; shareholderMeetings?: DigestMeetings | null; nullReason: string | null }
    dividendsThisMonth: { dividends: DigestDividend[] | null; nullReason: string | null }
  }
  watchlist: {
    // 範圍內沒持有的檔數；heldSymbolCount 是持有、所以移到持股那邊的檔數（帳本取不到時不排除、是 null）
    symbolCount: number
    heldSymbolCount?: number | null
    recentEvents?: DigestStockEvents
    peRatioRiverBands: { entries: DigestRiverBand[] | null; nullReason: string | null }
  }
}

// 事件清單（SharedEventList）的一段與一列（2026-12-04，使用者看了設計第 20 版選方案二「依種類分段」，原因是表格這個元件選錯了：
// 「選了一個特別不適合的呈現的元件，所以怎麼改都怪怪的」）。一種事一段，小標寫一次種類與幾檔；每一列照那一種資料排，
// 不是每列都塞進同一個「內容」欄
export type EventIcon = 'lock' | 'warning' | 'coin' | 'document' | 'chart' | 'calendar' | 'user' | 'money' | 'river'
export interface EventItem {
  symbol: string
  to: string
  // 右邊：時間（重大訊息、注意股的名單日）、金額（入帳、除權息預估、本益比）、期間（處置股）或一個詞（股東會）
  meta?: string | null
  // meta 是這一列最要緊的數字：粗體
  strong?: boolean
  // 自己一行的字：重大訊息的主旨（內文大小），或一句說明（小字）
  headline?: string | null
  detail?: string | null
  // 重大訊息的負面事件類別：主旨前一個中性的小標籤（同重大訊息頁）
  tag?: string | null
  // 月營收：營收與年增率兩欄對齊，不用 meta 與 detail
  figures?: [string, string] | null
}
export interface EventSection { key: string; icon: EventIcon; label: string; items: EventItem[] }

// 讀不到（數據中台的端點取不到）交給全站的讀取失敗提示；開休市日表涵蓋不到是另一回事，那一塊自己說
export const UPSTREAM_UNAVAILABLE = 'upstream_unavailable'

const DIVIDENDS_PAGE = '/holdings/dividends'
const amount = (value: number) => groupThousands(String(Math.round(value)))
// 每股最多 4 位小數、配股最多 6 位（上游浮點數帶雜訊，同配息日程頁）
const cashText = (value: number) => String(Number(value.toFixed(4)))
const ratioOf = (value: number) => String(Number(value.toFixed(6)))
// ponytail: 00 開頭是 ETF，同 securityPath 的規則；哪天有例外改讀公司目錄的 kind
const cashWord = (symbol: string) => (symbol.startsWith('00') ? '收益分配' : '現金股利')
const bySymbol = <T extends { symbol: string }>(list: T[]) => [...list].sort((a, b) => a.symbol.localeCompare(b.symbol))
const isItem = (item: EventItem | null): item is EventItem => item !== null
// 一段：沒有列就沒有這一段
const section = (key: string, icon: EventIcon, label: string, items: EventItem[]): EventSection | null => (items.length ? { key, icon, label, items } : null)
export const eventSections = (list: (EventSection | null)[]) => list.filter((entry): entry is EventSection => entry !== null)

// 處置股：期間在右邊，處置中／將處置一行小字
export function dispositionSection(events: DigestStockEvents | undefined): EventSection | null {
  return section('disposition', 'lock', '處置股', bySymbol(events?.dispositionStocks?.entries ?? []).map(entry => ({
    symbol: entry.symbol,
    to: securityPath(entry.symbol),
    meta: `${monthDay(entry.startDate)}～${monthDay(entry.endDate)}`,
    detail: entry.status === 'upcoming' ? '將處置' : '處置中'
  })))
}

// 注意股：名單是哪一天在右邊，原因一行小字
export function attentionSection(events: DigestStockEvents | undefined): EventSection | null {
  return section('attention', 'warning', '注意股', bySymbol(events?.attentionStocks?.entries ?? []).map(entry => ({
    symbol: entry.symbol,
    to: securityPath(entry.symbol),
    meta: monthDay(entry.tradeDate),
    detail: entry.reason ?? '列為注意股'
  })))
}

// 今天入帳：現金照發放日、配股照配股發放日，兩個都是今天的各一列；金額在右邊
export function paidTodaySection(dividends: DigestDividend[], today: string): EventSection | null {
  return section('paid', 'coin', '今天入帳', bySymbol(dividends).flatMap(event => ([
    event.paymentDate === today
      ? { symbol: event.symbol, to: DIVIDENDS_PAGE, meta: event.cashAmount === null ? '金額還沒公布' : `${amount(event.cashAmount)} 元`, strong: event.cashAmount !== null, detail: cashWord(event.symbol) }
      : null,
    event.stockDividendDistributionDate === today && event.stockShares
      ? { symbol: event.symbol, to: DIVIDENDS_PAGE, meta: `${groupThousands(event.stockShares)} 股`, strong: true, detail: '配股' }
      : null
  ] as (EventItem | null)[]).filter(isItem)))
}

// 重大訊息：新的在上面；今天的寫時刻，前一個交易日的連日期；主旨自己一行
export function announcementSection(events: DigestStockEvents | undefined, today: string): EventSection | null {
  const entries = [...(events?.materialAnnouncements?.entries ?? [])].sort((a, b) => (b.announcedAt ?? '').localeCompare(a.announcedAt ?? '') || a.symbol.localeCompare(b.symbol))
  return section('announcement', 'document', '重大訊息', entries.map((entry) => {
    const moment = taipeiMinute(entry.announcedAt)
    const day = moment?.slice(0, 10) ?? entry.announcementDate
    const when = day === today ? (moment?.slice(11) ?? null) : [monthDay(day), moment?.slice(11)].filter(Boolean).join(' ')
    return {
      symbol: entry.symbol,
      to: `/stock/${entry.symbol}/announcements`,
      meta: when,
      headline: entry.subject?.replace(/\s+/g, ' ').trim() || '（沒有主旨）',
      tag: negativeEventLabel(entry.negativeEvent)
    }
  }))
}

// 月營收：營收與年增率兩欄對齊；都是同一個月就把月份寫進小標（「11 月營收」），不然寫在營收前面。年減寫「年減」不寫負號，營收千元
export function revenueSection(events: DigestStockEvents | undefined): EventSection | null {
  const entries = bySymbol(events?.monthlyRevenues?.entries ?? [])
  const monthOf = (yearMonth: string) => `${Number(yearMonth.slice(5, 7))} 月`
  const oneMonth = new Set(entries.map(entry => entry.yearMonth)).size === 1
  return section('revenue', 'chart', oneMonth ? `${monthOf(entries[0]!.yearMonth)}營收` : '月營收', entries.map((entry) => {
    const money = entry.currentMonthRevenue === null ? '－' : formatMoney(entry.currentMonthRevenue * 1000)
    return {
      symbol: entry.symbol,
      to: `/stock/${entry.symbol}/monthly-revenue`,
      figures: [oneMonth ? money : `${monthOf(entry.yearMonth)} ${money}`, entry.yoyChangePct === null ? '' : `${entry.yoyChangePct < 0 ? '年減' : '年增'} ${Math.abs(entry.yoyChangePct).toFixed(2)}%`]
    }
  }))
}

// 內部人申報轉讓：一檔一列，一共要轉讓幾張在右邊；誰、怎麼轉讓、哪天申報一行小字，好幾位申報的寫幾位（每一位的張數在個股那一頁）
export function insiderSection(events: DigestStockEvents | undefined): EventSection | null {
  const entries = bySymbol(events?.insiderTransfers?.entries ?? [])
  return section('insider', 'user', '內部人申報轉讓', [...new Set(entries.map(entry => entry.symbol))].map((symbol) => {
    const own = entries.filter(entry => entry.symbol === symbol)
    const once = (texts: string[]) => [...new Set(texts)].join('、')
    return {
      symbol,
      to: `/stock/${symbol}/insider-transfers`,
      meta: lotsText(own.reduce((sum, entry) => sum + sharesOf(entry.plannedTransferShares), 0)),
      strong: true,
      detail: [own.length === 1 ? own[0]!.declarantRole : `${own.length} 位內部人`, once(own.map(transferMethodText)), `${once(own.map(entry => monthDay(entry.declarationDate)))} 申報`].join('・')
    }
  }))
}

// 下一個交易日除權息：預估在右邊；每股、股數與入帳日一行小字。股數是今天的持股（業務中台 sharesHeldIsEstimate）。除息日與除權日不同天的拆成兩筆
//（withExType），只留那一天的；同一段裡有除息也有除權時小標寫「除權息」，每一列寫出自己是哪一種
export function exRightsSection(dividends: DigestDividend[], day: string): EventSection | null {
  const events = bySymbol(dividends).flatMap(raw => withExType(raw) as (DigestDividend & { exDate: string; exType: string })[]).filter(event => event.exDate === day)
  const types = new Set(events.map(event => event.exType))
  const typeOf = (exType: string) => EX_TYPE_LABELS[exType] ?? '除權息'
  return section('exRights', 'calendar', types.size === 1 ? typeOf(events[0]!.exType) : '除權息', events.map((event) => {
    const cash = event.exType !== '權' ? (event.cashDividend === null ? '每股金額還沒公布' : `每股 ${cashText(event.cashDividend)} 元`) : null
    const stock = event.exType !== '息' && event.stockDividendRatio !== null ? `配 ${ratioOf(event.stockDividendRatio)} 股` : null
    const perShare = cash && stock ? `${cash}、${stock}` : cash ?? (stock ? `每股${stock}` : null)
    const estimate = [
      event.exType !== '權' && event.cashAmount !== null ? `${amount(event.cashAmount)} 元` : null,
      event.exType !== '息' && event.stockShares ? `${groupThousands(event.stockShares)} 股` : null
    ].filter(Boolean).join('、')
    const payDay = event.exType === '權' ? event.stockDividendDistributionDate : event.paymentDate
    const pay = payDay ? `${monthDay(payDay)} 入帳` : event.exType === '權' ? null : '入帳日還沒公布'
    return {
      symbol: event.symbol,
      to: DIVIDENDS_PAGE,
      meta: estimate ? `預估 ${estimate}` : null,
      strong: !!estimate,
      detail: [types.size === 1 ? null : typeOf(event.exType), perShare, `你有 ${groupThousands(event.sharesHeld)} 股`, pay].filter(Boolean).join('・')
    }
  }))
}

// 下一個交易日開的股東會：常會／臨時會在右邊
export function meetingSection(meetings: DigestMeetings | null | undefined): EventSection | null {
  return section('meeting', 'user', '股東會', bySymbol(meetings?.entries ?? []).map(entry => ({
    symbol: entry.symbol,
    to: `/stock/${entry.symbol}/profile`,
    meta: entry.meetingType === 'special' ? '股東臨時會' : entry.meetingType === 'regular' ? '股東常會' : '股東會'
  })))
}

// 下一個交易日在繳款期間的現金增資（業務中台照轉 GET /market/capital-increases 的 paying）：認購價在右邊，繳款期間與每仟股一行小字
export function paymentSection(rows: PayingCapitalIncrease[]): EventSection | null {
  return section('payment', 'money', '增資繳款', bySymbol(rows).map(row => ({
    symbol: row.symbol,
    to: `/calendar/capital-increases#ci-${row.symbol}`,
    meta: row.subscriptionPricePerShare ? `認購價 ${priceText(row.subscriptionPricePerShare)} 元` : '還沒定價',
    detail: [`繳款 ${periodText(row.subscriptionPaymentStartDate, row.subscriptionPaymentEndDate)}`, row.stockHoldingRatio ? `每仟股可認購 ${ratioText(row)} 股` : null].filter(Boolean).join('・')
  })))
}

// 觀察清單的本益比河流圖位置：比值在右邊，位置一行小字（使用者：破底與底層才列、照型錄的區間名稱）；不認得的位置不列
export function riverSection(entries: DigestRiverBand[]): EventSection | null {
  return section('river', 'river', '本益比', bySymbol(entries).flatMap(entry => (RIVER_ZONE_NAMES[entry.peRatioRiverBand]
    ? [{
        symbol: entry.symbol,
        to: `/stock/${entry.symbol}/pe-ratio`,
        meta: typeof entry.riverPeRatio === 'number' ? `${entry.riverPeRatio.toFixed(2)} 倍` : null,
        strong: true,
        detail: `在近 5 年河流圖的${RIVER_ZONE_NAMES[entry.peRatioRiverBand]}`
      }]
    : [])))
}

// 這個月入帳的現金股利：一筆一列（業務中台已經依入帳日排），金額沒有的寫「－」，合計只加有的。同一種資料一列一列比，所以照舊是表格
export function monthRows(dividends: DigestDividend[], today: string) {
  const rows = dividends.map(event => ({
    symbol: event.symbol,
    exText: event.exDividendDate ? monthDay(event.exDividendDate) : '－',
    payText: event.paymentDate === today ? '今天' : event.paymentDate ? monthDay(event.paymentDate) : '－',
    amountText: event.cashAmount === null ? '－' : amount(event.cashAmount)
  }))
  return { rows, total: amount(dividends.reduce((sum, event) => sum + (event.cashAmount ?? 0), 0)), monthText: `${Number(today.slice(5, 7))} 月` }
}

// 「明天」是業務中台照開休市日算的下一個交易日；不是日曆上的明天（週五、連假前）就寫出是哪一天
// 今日摘要側欄的資料時間（2026-12-07）：下一個交易日是哪天，不管是不是日曆上的明天都寫出日期
export function nextTradeDayLine(next: string | null): string | null {
  return next ? `下一個交易日 ${monthDay(next)} 週${weekdayOf(next)}` : null
}

const weekdayOf = (day: string) => '日一二三四五六'[new Date(`${day}T00:00:00Z`).getUTCDay()]

export function nextDayWords(today: string, next: string | null): { title: string; lead: string } {
  if (!next) return { title: '下一個交易日有什麼？', lead: '下一個交易日' }
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  if (next === tomorrow) return { title: `明天（${monthDay(next)}）有什麼？`, lead: '明天' }
  return { title: `下一個交易日（${monthDay(next)} 週${weekdayOf(next)}）有什麼？`, lead: `${monthDay(next)}` }
}

// 每一塊底下那一行：重大訊息到哪一刻、收盤資料（注意股與處置股的名單、河道位置）是哪一天；列出注意股或處置股時照全站規則寫交易所的出處
//（2026-11-24，證交所網站使用條款第 8 條）
export function eventsNote(events: DigestStockEvents | undefined, closeDates: (string | null | undefined)[] = []): { text: string | null; credit: string | null } {
  const moment = taipeiMinute(events?.materialAnnouncements?.classifiedThrough)
  const close = [...closeDates, events?.attentionStocks?.latestListDate, events?.dispositionStocks?.latestListDate].filter((day): day is string => !!day).sort().at(-1)
  const parts = [moment ? `重大訊息到 ${monthDay(moment.slice(0, 10))} ${moment.slice(11)}` : null, close ? `收盤資料 ${monthDay(close)}` : null].filter(Boolean)
  // 括號裡寫它出處的是哪幾種（篩選結果表 2026-12-09 起不寫這一行，這裡照舊）
  const credited = [events?.attentionStocks?.entries.length ? '注意股' : null, events?.dispositionStocks?.entries.length ? '處置股' : null].filter(Boolean)
  return { text: parts.length ? parts.join('・') : null, credit: credited.length ? `資料來源：臺灣證券交易所、證券櫃檯買賣中心（${credited.join('、')}）` : null }
}
