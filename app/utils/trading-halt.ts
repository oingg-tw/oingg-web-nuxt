// 停止買賣與下市的一句話（2026-10-22，使用者：「做吧」「好」——摘要卡股價下面的灰字，同興櫃「沒有成交價」那句）。停止買賣期間股價與
// 逐日指標都停住，讀者會以為資料壞了。資料是 業務中台 的 tradingHalt、delisting（analysis 依台北日期算好 status；admin-vue 的公司檢視
// 寫法相同）。被 scripts/check-trading-halt.mjs 直接 import，所以零 import
// 日期三欄是 2026-11-16 詞彙檢核 X6 的新名（原本 haltFrom／haltTo／resumeOn）
export interface TradingHalt {
  // 'active' 停止買賣中、'upcoming' 已公告還沒開始；其他值不顯示（說不出對的話）
  status: string
  reason: string | null
  haltStartDate: string
  haltEndDate: string | null
  resumeDate: string | null
}

// 'other' 與上游之後新增的原因不寫原因
const REASONS: Record<string, string> = {
  capital_reduction: '減資換發',
  par_value_change: '面額變更換發',
  pending_announcement: '重大訊息待公布',
  regulatory: '主管機關處分'
}

// 日期寫 M/D；跨年、或沒有結束日（處分可能拖很久）才帶年份。不看「今天」：伺服器與瀏覽器的今天在跨年那幾小時不一樣，畫出來會對不上
const monthDay = (iso: string, withYear: boolean) => `${withYear ? `${iso.slice(0, 4)}/` : ''}${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const dateSpan = (start: string, end: string) => `${monthDay(start, start.slice(0, 4) !== end.slice(0, 4))}～${monthDay(end, start.slice(0, 4) !== end.slice(0, 4))}`

export function tradingHaltText(halt: TradingHalt | null | undefined): string | null {
  if (!halt || (halt.status !== 'active' && halt.status !== 'upcoming')) return null
  const dates = [halt.haltStartDate, halt.haltEndDate, halt.resumeDate].filter((date): date is string => !!date)
  const withYear = !halt.haltEndDate || new Set(dates.map(date => date.slice(0, 4))).size > 1
  const day = (iso: string) => monthDay(iso, withYear)
  const span = halt.haltEndDate ? `${day(halt.haltStartDate)}～${day(halt.haltEndDate)}` : `${day(halt.haltStartDate)} 起`
  const reason = halt.reason ? REASONS[halt.reason] : undefined
  const resume = halt.resumeDate ? `，預計 ${day(halt.resumeDate)} 恢復` : ''
  return `${halt.status === 'active' ? '停止買賣中' : '將停止買賣'}（${reason ? `${reason}，` : ''}${span}）${resume}`
}

// 下市：名單上的公司只有還沒生效的公告與 90 天內剛生效的（證交所會重複使用代號）；已經不在名單上的，離開那一次一直給
export interface Delisting {
  // 'announced' 已公告、還沒到；'effective' 已生效；其他值不顯示
  status: string
  // ETF 查不到下市日時是 null，改寫最後成交日（2026-12-24）：兩所的下市公告沒有 ETF，不拿最後成交日冒充
  date: string | null
  lastTradeDate?: string | null
  // sii 上市、otc 上櫃、rotc 興櫃（2026-12-23，數據中台加的欄位）：上櫃寫下櫃、興櫃是終止興櫃買賣，同搜尋與基本資料頁的說法
  market?: string | null
}

// 公告的只寫 M/D：到下市通常一兩個月，不會讀錯年。已經生效的帶年份：2026-12-23 起上游不限 90 天，可能是好幾年前的（凱基人壽 2021/12/30）
export function delistingText(delisting: Delisting | null | undefined): string | null {
  if (!delisting) return null
  const what = { otc: '下櫃', rotc: '終止興櫃買賣' }[delisting.market ?? ''] ?? '下市'
  if (!delisting.date) return delisting.status === 'effective' ? `已${what}${delisting.lastTradeDate ? `（最後成交日 ${monthDay(delisting.lastTradeDate, true)}）` : ''}` : null
  if (delisting.status === 'announced') return `已公告 ${monthDay(delisting.date, false)} ${what}`
  if (delisting.status === 'effective') return `已於 ${monthDay(delisting.date, true)} ${what}`
  return null
}

// 處置、可能達處置、注意股票、全額交割（2026-11-24；使用者 11-23 核准摘要卡的風險狀態，數據中台 00185-jqq 的 quote 四欄、業務中台照轉）。
// 跟停止買賣一樣是帶日期的狀態，不是說明；status 由上游依台北日期算好（同 tradingHalt），沒見過的值不顯示
export interface TradingStatuses {
  // 那一所最新交易日公布為注意股票
  attention?: { tradeDate: string } | null
  // 最新交易日「注意累計次數可能達處置標準」名單；一則可能同時符合好幾條。windowTradingDays null＝連續 noticeCount 次
  nearDispositionThreshold?: { announcedDate: string; clauses: { noticeCount: number; windowTradingDays: number | null; startDate: string; endDate: string }[] } | null
  // round、reasonSummary、measuresSummary、announcementUrl：說明框的第幾次、短版原因與措施、交易所的處置公告頁（2026-12-09，數據中台；
  // 使用者看 3653 健策問「依據是甚麼? 可以連回去MOPS或是哪邊的網站嗎?」，選「原因＋措施＋交易所連結」）。沒有就照舊只寫期間
  disposition?: { status: string; startDate: string; endDate: string; round?: number | null; reasonSummary?: string | null; measuresSummary?: string | null; announcementUrl?: string | null } | null
  // 11-26 起上游再加 startDate 與 status（指定全額交割的生效日）；在那之前只有名單日期，所以只寫「全額交割中」
  alteredTradingMethod?: { listedDate: string; startDate?: string | null; status?: string } | null
}

// 一個狀態一筆，重的在前：label 是名稱旁的短標籤（2026-11-24，使用者：「注意股票 可以不用文字而是用顏色的方式呈現」→ 選「名稱旁加小標籤」，
// 「因為底下多出一兩行文字實在破壞排版」），text 是點標籤看到的那一句（帶日期）。注意股票只在沒有處置、可能達處置時寫：可能達處置那句的次數
// 已經算進這一次的注意
// details：處置的期間、原因、措施（電腦的小框在那一句底下寫原因與措施，手機的面板一格一格列）；link：另開新視窗的交易所公告
export interface TradingStatusItem { label: string; text: string; details?: { label: string; value: string }[]; link?: { href: string; text: string } }

// 第二次處置櫃買叫「再次處置」，兩所都寫「第二次處置」（2026-12-09）：讀者看到的是同一件事
const DISPOSITION_ROUND: Record<number, string> = { 1: '第一次處置', 2: '第二次處置' }

export function tradingStatusItems(statuses: TradingStatuses | null | undefined): TradingStatusItem[] {
  if (!statuses) return []
  const items: TradingStatusItem[] = []
  const altered = statuses.alteredTradingMethod
  if (altered) {
    const since = altered.startDate ? `（${monthDay(altered.startDate, true)} 起）` : ''
    if (!altered.status || altered.status === 'active') items.push({ label: '全額交割', text: `全額交割中${since}` })
    else if (altered.status === 'upcoming' && since) items.push({ label: '將全額交割', text: `將全額交割${since}` })
  }
  const disposition = statuses.disposition
  const disposed = disposition && (disposition.status === 'active' || disposition.status === 'upcoming')
  if (disposed) {
    const state = disposition.status === 'active' ? '處置中' : '將處置'
    const round = DISPOSITION_ROUND[disposition.round ?? 0]
    // 上游的網址直接進 href：只收 http(s)（同 websiteHref），上櫃的連櫃買、其餘連證交所
    const href = disposition.announcementUrl && /^https?:\/\/\S+$/i.test(disposition.announcementUrl) ? disposition.announcementUrl : null
    items.push({
      label: state,
      text: `${state}（${dateSpan(disposition.startDate, disposition.endDate)}）${round ? `・${round}` : ''}`,
      details: [
        { label: '期間', value: `${dateSpan(disposition.startDate, disposition.endDate)}${round ? `，${round}` : ''}` },
        { label: '原因', value: disposition.reasonSummary },
        { label: '措施', value: disposition.measuresSummary }
      ].filter((row): row is { label: string; value: string } => !!row.value),
      link: href ? { href, text: href.split('/')[2]?.endsWith('tpex.org.tw') ? '櫃買處置公告' : '證交所處置公告' } : undefined
    })
  }
  // 每條的起訖跟「近 N 個營業日」「連續 N 次」說的是同一段，只寫公告日（手機上兩條各帶起訖會折成三行）
  const near = statuses.nearDispositionThreshold
  const clauses = near?.clauses ?? []
  if (near && clauses.length) {
    const clauseText = (clause: (typeof clauses)[number]) => `${clause.windowTradingDays === null ? '連續' : `近 ${clause.windowTradingDays} 個營業日`} ${clause.noticeCount} 次`
    items.push({ label: '可能達處置', text: `可能達處置標準：${clauses.map(clauseText).join('、')}注意（${monthDay(near.announcedDate, false)} 公布）` })
  }
  if (statuses.attention && !disposed && !clauses.length) items.push({ label: '注意股', text: `注意股票（${monthDay(statuses.attention.tradeDate, false)} 公布）` })
  return items
}
