import type { HoldingDividendEvent } from '~/composables/holdings/holdings-model'
import type { PayingCapitalIncrease } from '~/utils/capital-increases'

// 今日摘要（持股每日摘要，/holdings/today，2026-11-30；設計 https://claude.ai/artifact/TJ3RcSQYGqyM6cf3GKbiPy 第 14 版，使用者：「是確認了沒錯
// 因為 設計風格一致 有質感 沒有過分留白 也不擁擠 也沒有重複資訊」）。資料是業務中台的 GET /holdings/digest（3ed0739，合約 HoldingDigest）：
// 每一塊各自成敗，陣列是 null 時看 nullReason。第一版有今天入帳的股利、下一個交易日的除權息與增資繳款、這個月入帳的股利、觀察清單的
// 河流圖位置；第二版（67806cc，數據中台的 POST /stocks/events）加重大訊息、月營收、注意股、處置股、股東會與觀察清單的事件，觀察清單排除
// 已持有的。內部人申報等公開觀測站回補完再加（只增不改）。這支只把回應寫成畫面的字，不算日期、不算金額：今天、前後一個交易日、入帳日、
// 範圍都照業務中台。被 scripts/check-holdings-digest.mjs 直接 import，網站裡自動匯入的（groupThousands、formatMoney、withExType、
// EX_TYPE_LABELS、RIVER_ZONE_NAMES、monthDay、shortDayLabel、negativeEventLabel、taipeiMinute、增資那幾支）由它掛在 globalThis

// 股利每一筆同 GET /holdings/dividends（除權息日還沒拆成 exDate／exType）
export type DigestDividend = Omit<HoldingDividendEvent, 'exDate' | 'exType'> & { exDividendDate: string | null; exRightsDate: string | null }
export interface DigestRiverBand {
  symbol: string
  // peRatioRiverBand.5Y_1D：0 破底、1 底層
  peRatioRiverBand: number
  knowledgeDate: string | null
  // 河流圖本益比（數據中台 riverPeRatio，2026-11-30）：河道判斷層級用的那個比值（收盤 ÷ 當天生效的近四季 EPS），跟位置永遠對得上；即時本益比的分母不同。
  // 業務中台加進來之前沒有這一欄，收盤批次寫值之前是 null：沒有就只寫位置
  riverPeRatio?: number | null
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
export interface DigestMeetings { latestGeneratedDate: string | null; entries: { symbol: string; meetingDate: string; meetingType: string }[] }
export interface DigestStockEvents {
  materialAnnouncements?: DigestAnnouncements | null
  monthlyRevenues?: DigestRevenues | null
  attentionStocks?: DigestAttention | null
  dispositionStocks?: DigestDisposition | null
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

// tag：重大訊息的負面事件類別，畫在主旨前（同重大訊息頁的中性小標籤）
export interface DigestRow { label: string; text: string; to: string; tag?: string | null }
export interface DigestGroup { symbol: string; rows: DigestRow[] }

// 讀不到（數據中台的端點取不到）交給全站的讀取失敗提示；開休市日表涵蓋不到是另一回事，那一塊自己說
export const UPSTREAM_UNAVAILABLE = 'upstream_unavailable'

const DIVIDENDS_PAGE = '/holdings/dividends'
const amount = (value: number) => groupThousands(String(Math.round(value)))
// 每股最多 4 位小數、配股最多 6 位（上游浮點數帶雜訊，同配息日程頁）
const cashText = (value: number) => String(Number(value.toFixed(4)))
const ratioOf = (value: number) => String(Number(value.toFixed(6)))
// ponytail: 00 開頭是 ETF，同 securityPath 的規則；哪天有例外改讀公司目錄的 kind
const cashWord = (symbol: string) => (symbol.startsWith('00') ? '收益分配' : '現金股利')

// 同一檔的列排在一起，照第一次出現的順序（呼叫端先排好）
export function groupBySymbol(rows: (DigestRow & { symbol: string })[]): DigestGroup[] {
  const groups = new Map<string, DigestRow[]>()
  for (const { symbol, ...row } of rows) groups.set(symbol, [...(groups.get(symbol) ?? []), row])
  return [...groups].map(([symbol, list]) => ({ symbol, rows: list }))
}

const bySymbol = <T extends { symbol: string }>(list: T[]) => [...list].sort((a, b) => a.symbol.localeCompare(b.symbol))

// 今天入帳：現金照發放日、配股照配股發放日，兩個都是今天的各一列
export function paidTodayRows(dividends: DigestDividend[], today: string): (DigestRow & { symbol: string })[] {
  return bySymbol(dividends).flatMap(event => [
    event.paymentDate === today ? { symbol: event.symbol, label: '入帳', text: event.cashAmount === null ? `${cashWord(event.symbol)}今天入帳` : `${cashWord(event.symbol)} ${amount(event.cashAmount)} 元今天入帳`, to: DIVIDENDS_PAGE } : null,
    event.stockDividendDistributionDate === today && event.stockShares ? { symbol: event.symbol, label: '入帳', text: `配股 ${groupThousands(event.stockShares)} 股今天入帳`, to: DIVIDENDS_PAGE } : null
  ].filter((row): row is DigestRow & { symbol: string } => row !== null))
}

// 下一個交易日除權息：股數是今天的持股（業務中台 sharesHeldIsEstimate）。除息日與除權日不同天的拆成兩筆（withExType），只留那一天的
export function exDateRows(dividends: DigestDividend[], day: string): (DigestRow & { symbol: string })[] {
  return bySymbol(dividends).flatMap(raw => withExType(raw) as (DigestDividend & { exDate: string; exType: string })[])
    .filter(event => event.exDate === day)
    .map((event) => {
      const cash = event.exType !== '權' ? (event.cashDividend === null ? '每股金額還沒公布' : `每股 ${cashText(event.cashDividend)} 元`) : null
      const stock = event.exType !== '息' && event.stockDividendRatio !== null ? `配 ${ratioOf(event.stockDividendRatio)} 股` : null
      const perShare = cash && stock ? `${cash}、${stock}` : cash ?? (stock ? `每股${stock}` : '')
      const estimate = [
        event.exType !== '權' && event.cashAmount !== null ? `${amount(event.cashAmount)} 元` : null,
        event.exType !== '息' && event.stockShares ? `${groupThousands(event.stockShares)} 股` : null
      ].filter(Boolean).join('、')
      const payDay = event.exType === '權' ? event.stockDividendDistributionDate : event.paymentDate
      const pay = payDay ? `，${monthDay(payDay)} 入帳` : event.exType === '權' ? '' : '，入帳日還沒公布'
      return { symbol: event.symbol, label: EX_TYPE_LABELS[event.exType] ?? '除權息', text: `${perShare}，你有 ${groupThousands(event.sharesHeld)} 股${estimate ? `，預估 ${estimate}` : ''}${pay}`, to: DIVIDENDS_PAGE }
    })
}

// 下一個交易日在繳款期間的現金增資（業務中台照轉 GET /market/capital-increases 的 paying）
export function paymentRows(rows: PayingCapitalIncrease[]): (DigestRow & { symbol: string })[] {
  return bySymbol(rows).map(row => ({
    symbol: row.symbol,
    label: '增資繳款',
    text: [
      `繳款 ${periodText(row.subscriptionPaymentStartDate, row.subscriptionPaymentEndDate)}`,
      row.stockHoldingRatio ? `每仟股可認購 ${ratioText(row)} 股` : null,
      row.subscriptionPricePerShare ? `認購價 ${priceText(row.subscriptionPricePerShare)} 元` : '還沒定價'
    ].filter(Boolean).join('，'),
    to: `/calendar/capital-increases#ci-${row.symbol}`
  }))
}

// 觀察清單的本益比河流圖位置：只寫位置（使用者：破底與底層才列、照型錄的區間名稱），照觀察清單的順序
export function riverRows(entries: DigestRiverBand[]): (DigestRow & { symbol: string })[] {
  return entries.flatMap(entry => (RIVER_ZONE_NAMES[entry.peRatioRiverBand]
    ? [{ symbol: entry.symbol, label: '本益比', text: `${typeof entry.riverPeRatio === 'number' ? `${entry.riverPeRatio.toFixed(2)} 倍，` : ''}在近 5 年河流圖的${RIVER_ZONE_NAMES[entry.peRatioRiverBand]}`, to: `/stock/${entry.symbol}/pe-ratio` }]
    : []))
}

// 這個月入帳的現金股利：一筆一列（業務中台已經依入帳日排），金額沒有的寫「－」，合計只加有的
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
export function nextDayWords(today: string, next: string | null): { title: string; lead: string } {
  if (!next) return { title: '下一個交易日有什麼？', lead: '下一個交易日' }
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  if (next === tomorrow) return { title: `明天（${monthDay(next)}）有什麼？`, lead: '明天' }
  return { title: `下一個交易日（${monthDay(next)} 週${'日一二三四五六'[new Date(`${next}T00:00:00Z`).getUTCDay()]}）有什麼？`, lead: `${monthDay(next)}` }
}

// 河道位置是哪一天的收盤：列出來的幾檔裡最新的那一天
export function closeDateNote(entries: DigestRiverBand[]): string | null {
  const latest = entries.map(entry => entry.knowledgeDate).filter((day): day is string => !!day).sort().at(-1)
  return latest ? `收盤資料 ${monthDay(latest)}` : null
}

// 公告類四種，一檔裡的順序：處置股、注意股、重大訊息、月營收（先看要小心的）
export function stockEventRows(events: DigestStockEvents | undefined): (DigestRow & { symbol: string })[] {
  if (!events) return []
  return [
    ...(events.dispositionStocks?.entries ?? []).map(entry => ({
      symbol: entry.symbol,
      label: '處置股',
      text: `${monthDay(entry.startDate)}～${monthDay(entry.endDate)} ${entry.status === 'upcoming' ? '將處置' : '處置中'}`,
      to: securityPath(entry.symbol)
    })),
    ...(events.attentionStocks?.entries ?? []).map(entry => ({ symbol: entry.symbol, label: '注意股', text: `${monthDay(entry.tradeDate)} ${entry.reason ?? '列為注意股'}`, to: securityPath(entry.symbol) })),
    ...(events.materialAnnouncements?.entries ?? []).map(entry => ({
      symbol: entry.symbol,
      label: '重大訊息',
      text: entry.subject?.replace(/\s+/g, ' ').trim() || '（沒有主旨）',
      to: `/stock/${entry.symbol}/announcements`,
      tag: negativeEventLabel(entry.negativeEvent)
    })),
    ...(events.monthlyRevenues?.entries ?? []).map(entry => ({
      symbol: entry.symbol,
      label: '月營收',
      text: [
        `${Number(entry.yearMonth.slice(5, 7))} 月營收${entry.currentMonthRevenue === null ? '公布了' : ` ${formatMoney(entry.currentMonthRevenue * 1000)}`}`,
        entry.yoyChangePct === null ? null : `${entry.yoyChangePct < 0 ? '年減' : '年增'} ${Math.abs(entry.yoyChangePct).toFixed(2)}%`
      ].filter(Boolean).join('，'),
      to: `/stock/${entry.symbol}/monthly-revenue`
    }))
  ]
}

// 下一個交易日開的股東會
export function meetingRows(meetings: DigestMeetings | null | undefined): (DigestRow & { symbol: string })[] {
  return (meetings?.entries ?? []).map(entry => ({
    symbol: entry.symbol,
    label: '股東會',
    text: entry.meetingType === 'special' ? '股東臨時會' : entry.meetingType === 'regular' ? '股東常會' : '股東會',
    to: `/stock/${entry.symbol}/profile`
  }))
}

// 每一塊底下那一行：重大訊息到哪一刻、收盤資料（注意股與處置股的名單、河道位置）是哪一天；列出注意股或處置股時照全站規則寫交易所的出處
//（2026-11-24，證交所網站使用條款第 8 條）
export function eventsNote(events: DigestStockEvents | undefined, closeDates: (string | null | undefined)[] = []): { text: string | null; credit: string | null } {
  const moment = taipeiMinute(events?.materialAnnouncements?.classifiedThrough)
  const close = [...closeDates, events?.attentionStocks?.latestListDate, events?.dispositionStocks?.latestListDate].filter((day): day is string => !!day).sort().at(-1)
  const parts = [moment ? `重大訊息到 ${monthDay(moment.slice(0, 10))} ${moment.slice(11)}` : null, close ? `收盤資料 ${monthDay(close)}` : null].filter(Boolean)
  // 同篩選結果表的寫法（SharedMetricTable 的 sourceNote）：括號裡寫它出處的是哪幾種
  const credited = [events?.attentionStocks?.entries.length ? '注意股' : null, events?.dispositionStocks?.entries.length ? '處置股' : null].filter(Boolean)
  return { text: parts.length ? parts.join('・') : null, credit: credited.length ? `資料來源：臺灣證券交易所、證券櫃檯買賣中心（${credited.join('、')}）` : null }
}
