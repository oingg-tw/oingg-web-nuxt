import type { AuditOpinionEntry } from './audit-opinion'
import type { MetricsHistoryEntry, MetricsHistoryPoint } from '#shared/types/metrics-history'

// 查核與資金（/stock/{code}/audit-and-funds，2026-12-22；使用者貼 KY 股的指南：「希望設計指標頁面 名面上不說明清楚 避免法規爭議 但是專門放KY股
// 需要注意的事項」，設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #ky，「按照建議」）：每家公司都有這一頁，只列申報的數字與會計師的
// 意見，不寫門檻、不評等、不點名哪一類公司。被 scripts/check-audit-and-funds.mjs 直接 import，所以只有型別的 import

// 會計師的姓名：申報裡有全形空白（姓名三個字各隔一格），前後期寫法不同，比對與顯示都去掉
const accountantsOf = (entry: AuditOpinionEntry) => entry.accountants.map(name => name.replace(/[\s\u3000]/g, '')).filter(Boolean)
const sameAccountants = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join()

export interface AccountantChange { fiscalYear: number, fiscalQuarter: number | null, from: string[], to: string[] }
// 哪一期起換了簽證會計師（entries 新到舊）。沒有姓名的期別跳過，跟前一個有姓名的比
export function accountantChanges(entries: AuditOpinionEntry[]): AccountantChange[] {
  const named = entries.filter(entry => accountantsOf(entry).length)
  return named.slice(0, -1).flatMap((entry, index) => {
    const [to, from] = [accountantsOf(entry), accountantsOf(named[index + 1]!)]
    return sameAccountants(to, from) ? [] : [{ fiscalYear: entry.fiscalYear, fiscalQuarter: entry.fiscalQuarter, from, to }]
  })
}
export const accountantChangeText = ({ fiscalQuarter, from, to }: AccountantChange) => `Q${fiscalQuarter ?? 4} 起由${to.join('、')}簽證（原本是${from.join('、')}）。`

// 格子放得下的寫法；滑過去與答句寫全名（opinionName）
const SHORT_OPINIONS: Record<string, string> = {
  unqualified: '無保留',
  unqualified_with_emphasis: '無保留（加註）',
  qualified: '保留',
  going_concern_uncertainty: '繼續經營疑慮',
  adverse: '否定'
}
const NAMES: Record<string, string> = {
  unqualified: '無保留',
  unqualified_with_emphasis: '無保留，另加強調事項或其他事項段',
  qualified: '保留',
  going_concern_uncertainty: '繼續經營有重大不確定性',
  adverse: '否定'
}
// 核閱報告叫「無法作成結論」，查核報告才是「無法表示意見」（同 audit-opinion.ts）
const disclaimer = (entry: AuditOpinionEntry) => (entry.reportKind === 'review' ? '無法作成結論' : '無法表示意見')
export const shortOpinion = (entry: AuditOpinionEntry) => (entry.opinion === 'disclaimer_of_opinion' ? disclaimer(entry) : SHORT_OPINIONS[entry.opinion ?? ''] ?? '－')
export const opinionName = (entry: AuditOpinionEntry) => (entry.opinion === 'disclaimer_of_opinion' ? disclaimer(entry) : NAMES[entry.opinion ?? ''] ?? null)

export interface OpinionYear { year: number, quarters: (AuditOpinionEntry | null)[], changes: AccountantChange[] }
const YEARS = 5
export function opinionYears(entries: AuditOpinionEntry[]): OpinionYear[] {
  const changes = accountantChanges(entries)
  return [...new Set(entries.map(entry => entry.fiscalYear))].slice(0, YEARS).map(year => ({
    year,
    quarters: [1, 2, 3, 4].map(quarter => entries.find(entry => entry.fiscalYear === year && (entry.fiscalQuarter ?? 4) === quarter) ?? null),
    changes: changes.filter(change => change.fiscalYear === year)
  }))
}

// 答句：最近一期是誰、查核還是核閱、什麼意見；表格列的那幾年換過幾次。事務所是公司基本資料裡「現在」那一家，姓名對得上最近一期才寫
export function auditAndFundsAnswer(entries: AuditOpinionEntry[], firm: { name: string | null, auditors: (string | null)[] }): string | null {
  const latest = entries.find(entry => entry.opinion)
  if (!latest) return null
  const current = accountantsOf(latest)
  const sameFirm = firm.name && sameAccountants(current, firm.auditors.flatMap(name => (name ? [name.replace(/[\s\u3000]/g, '')] : [])))
  const by = sameFirm ? firm.name : current.length ? `會計師${current.join('、')}` : '會計師'
  const years = opinionYears(entries)
  const count = years.reduce((sum, year) => sum + year.changes.length, 0)
  return `${latest.fiscalYear} Q${latest.fiscalQuarter ?? 4} 由${by}${latest.reportKind === 'review' ? '核閱' : '查核'}，意見是「${opinionName(latest)}」；${years.at(-1)!.year} 年以來${count ? `換過 ${count} 次簽證會計師` : '沒有換過簽證會計師'}。`
}

// 現金與短期投資、有息負債占總資產：加總成兩條線。型錄的各項占比相加，四捨五入會差 0.01～0.02。
// shortcut: 在網站加總；數據中台的「現金與短期投資占總資產比」「有息負債占總資產比」上了（12-22 已提）就改讀那兩支，這一段刪掉
export const CASH_SHARE = 'cashAndShortTermInvestments'
export const DEBT_SHARE = 'interestBearingDebt'
const CASH_CODES = ['cashToAssetsRatio', 'currentFinancialAssetsToAssets']
const DEBT_CODES = ['shortTermBorrowingsToAssets', 'currentPortionOfLongTermDebtToAssets', 'longTermBorrowingsToAssets', 'bondsPayableToAssets']
function shareSum(values: MetricsHistoryEntry['values'], codes: string[]): MetricsHistoryPoint | null {
  const points = codes.map(code => values[code])
  const base = points.find(point => point)
  // 有一項讀不到就不加：少一項的合計會被讀成真的比較少
  if (!base || points.some(point => point?.value == null)) return base ? { ...base, value: null, nullReason: points.find(point => point?.value == null)?.nullReason ?? null } : null
  return { ...base, value: points.reduce((sum, point) => sum + point!.value!, 0) }
}
export const withFundShares = (entries: MetricsHistoryEntry[]): MetricsHistoryEntry[] => entries.map(entry => ({
  ...entry,
  values: { ...entry.values, [CASH_SHARE]: shareSum(entry.values, CASH_CODES), [DEBT_SHARE]: shareSum(entry.values, DEBT_CODES) } as MetricsHistoryEntry['values']
}))

// 每一年的每股盈餘、營業現金、自由現金與股利：近四季在第四季就是那一整年。新到舊，最多五年
export const FLOW_COLUMNS: Record<string, string> = { eps: '盈餘', ocfPerShare: '營業現金', fcfPerShare: '自由現金', dividendPerShare: '股利' }
// 金融保險業只列盈餘與股利：它們的營業現金含存款、放款與保費的進出，跟盈餘比沒有意義
export const flowCodes = (financial: boolean) => Object.keys(FLOW_COLUMNS).filter(code => !financial || code === 'eps' || code === 'dividendPerShare')
export const flowYears = (entries: MetricsHistoryEntry[]) => entries.filter(entry => entry.fiscalQuarter === 4 && Object.keys(FLOW_COLUMNS).some(code => entry.values[code]?.value != null)).slice(-YEARS).reverse()
// 每一年都有值才加總；缺一年的合計會少算
export function flowAnswer(years: MetricsHistoryEntry[], yuan: (value: number) => string, codes = flowCodes(false)): string | null {
  if (years.length < 2) return null
  const total = (code: string) => (codes.includes(code) && years.every(year => year.values[code]?.value != null) ? years.reduce((sum, year) => sum + year.values[code]!.value!, 0) : null)
  const [eps, cash, dividend] = [total('eps'), total('ocfPerShare'), total('dividendPerShare')]
  const parts = [
    eps === null ? null : `每股${eps < 0 ? '虧' : '賺'} ${yuan(Math.abs(eps))} 元`,
    cash === null ? null : `${cash < 0 ? '流出' : '收進'}營業現金 ${yuan(Math.abs(cash))} 元`,
    dividend === null ? null : `發出現金股利 ${yuan(dividend)} 元`
  ].filter(Boolean)
  return parts.length ? `${years.at(-1)!.fiscalYear}～${years[0]!.fiscalYear} 年合計，${parts.join('、')}。` : null
}

// 董事長、總經理與財務、會計、內部稽核主管的異動（2027-01-01；數據中台整理公開資訊觀測站的重大訊息，2008 年起）。不列姓名（2026-11-23 的規則）
export interface OfficerChange { announcementDate: string, role: string, changeReason: string | null, hasSuccessor: boolean | null }
export interface OfficerChanges { dataSince: string, entries: OfficerChange[] }
const OFFICER_ROLES: Record<string, string> = { chairman: '董事長', general_manager: '總經理', financial_officer: '財務主管', accounting_officer: '會計主管', internal_audit_officer: '內部稽核主管' }
const CHANGE_REASONS: Record<string, string> = {
  reassignment: '職務調整',
  term_ended_or_reelected: '任期屆滿或改選',
  appointed: '新任',
  personal: '個人因素',
  resigned_unspecified: '辭職，沒寫原因',
  retirement: '退休',
  dismissed: '解任',
  laid_off: '資遣',
  deceased: '逝世',
  other: '其他'
}
export const officerRoleText = (change: OfficerChange) => OFFICER_ROLES[change.role]!
const officerReasonText = (change: OfficerChange) => CHANGE_REASONS[change.changeReason ?? ''] ?? null
// 職務底下的小字：原因，還沒有人接任時才寫
export const officerNoteText = (change: OfficerChange) => [officerReasonText(change), change.hasSuccessor === false ? '公告時還沒有接任的人' : null].filter(Boolean).join('；')

// 同一天同一個職務公告兩則的併成一筆（台積電 2024-06-04 的董事長：股東會前後各一則），寫得出原因的那一則為準。不認得的職務不列；原因和接任都
// 沒有的也不列，看不出有沒有換人（台積電 2021-07-26 是同一個人連任）
export function officerChangeRows(entries: OfficerChange[]): OfficerChange[] {
  const rows: OfficerChange[] = []
  for (const entry of entries.filter(item => OFFICER_ROLES[item.role])) {
    const same = rows.find(row => row.announcementDate === entry.announcementDate && row.role === entry.role)
    if (!same) rows.push({ ...entry })
    else {
      same.changeReason ??= entry.changeReason
      same.hasSuccessor ??= entry.hasSuccessor
    }
  }
  return rows.filter(row => row.changeReason || row.hasSuccessor !== null)
}

// 答句：最近一次是哪一天、哪個職務、為什麼；同一天換好幾個的一起寫
export function officerChangeAnswer(rows: OfficerChange[], since: string, name: string): string {
  const latest = rows[0]
  if (!latest) return `${since.slice(0, 4)} 年以來查不到${name}更換董事長、總經理或財務、會計、內部稽核主管的公告。`
  const sameDay = rows.filter(row => row.announcementDate === latest.announcementDate)
  const reason = sameDay.length === 1 ? officerReasonText(latest) : null
  const open = sameDay.filter(row => row.hasSuccessor === false).map(officerRoleText)
  return `最近一次是 ${latest.announcementDate} 公告的${sameDay.map(officerRoleText).join('、')}異動${reason ? `（${reason}）` : ''}${open.length ? `，公告時${sameDay.length > 1 ? open.join('、') : ''}還沒有接任的人` : ''}。${since.slice(0, 4)} 年以來公告過 ${rows.length} 次。`
}
