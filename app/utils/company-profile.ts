import type { FactItem } from '~/components/shared/SharedFactList.vue'
import type { CompanyOfficer, CompanyProfileDetail } from '~/composables/stock/useCompanyProfile'
import type { Delisting } from '~/utils/trading-halt'
import type { MetricsHistoryEntry, MetricsHistoryPoint } from '#shared/types/metrics-history'

// 個股的基本資料怎麼寫（2026-11-08，指標速覽的基本資料卡與基本資料頁共用；設計頁 https://claude.ai/artifact/56HsmA1SowvPxnZ4vJzha4）。
// 金額與股數用全站的有效位數（formatMoney、formatSignificantDigits），沒有值寫「－」。scripts/check-company-profile.mjs 用 node 跑
// fullYears 與 officerText，所以這兩支不碰自動匯入的東西

// 上市寫上市日、上櫃寫上櫃日、興櫃寫興櫃登錄日（「登錄 2 年」）
export const MARKET_TEXT: Record<string, { name: string; date: string; since: string; joined: string; left: string }> = {
  sii: { name: '上市', date: '上市日', since: '上市', joined: '上市', left: '下市' },
  otc: { name: '上櫃', date: '上櫃日', since: '上櫃', joined: '上櫃', left: '下櫃' },
  rotc: { name: '興櫃', date: '興櫃登錄日', since: '登錄', joined: '登錄興櫃', left: '終止興櫃買賣' }
}

// 已經離開市場的公司（2026-12-23，數據中台把最後一份資料留著）：上市櫃的年數算到離開那天，不算到今天（凱基人壽 1987～2021 年是 34 年）
export const leftDate = (delisting: Delisting | null | undefined): string | null => (delisting?.status === 'effective' ? delisting.date : null)

// 「2024 年登錄興櫃，已經登錄 2 年」；離開了的寫「2024 年登錄興櫃、2026 年終止興櫃買賣」
export function companyDatesText(item: Pick<CompanyProfileDetail, 'market' | 'establishedDate' | 'listingDate'>, today: string, left: string | null): string {
  const market = MARKET_TEXT[item.market ?? '']
  const years = left ? null : fullYears(item.listingDate, today)
  const dates = [
    item.establishedDate ? `${item.establishedDate.slice(0, 4)} 年成立` : null,
    item.listingDate && market ? `${item.listingDate.slice(0, 4)} 年${market.joined}` : null,
    left && market ? `${left.slice(0, 4)} 年${market.left}` : null
  ].filter(Boolean).join('、')
  return [dates, years !== null && market ? `已經${market.since} ${years} 年` : null].filter(Boolean).join('，')
}

// from 到 today 滿幾年（都是台北日期 YYYY-MM-DD）；讀不懂或在 today 之後是 null
export function fullYears(from: string | null, today: string): number | null {
  if (!from || !/^\d{4}-\d{2}-\d{2}$/.test(from)) return null
  const years = Number(today.slice(0, 4)) - Number(from.slice(0, 4)) - (today.slice(5) < from.slice(5) ? 1 : 0)
  return years >= 0 ? years : null
}

const ROLE_NAMES: Record<CompanyOfficer['role'], string> = { chairman: '董事長', general_manager: '總經理', spokesperson: '發言人', deputy_spokesperson: '代理發言人' }

// 一個人怎麼寫（使用者 2026-11-08 確認）：職稱跟角色不同時放括號（「魏哲家（總裁）」），代理標出來（「（代理，總裁）」），法人董事寫代表人、
// 後面附法人全名（「蔡明興（富邦金融控股股份有限公司代表人）」）；法人沒寫代表人只寫法人名稱
export function officerText(officer: CompanyOfficer): string {
  if (!officer.name) return officer.corporationName ?? '－'
  const notes = [
    officer.isActing ? '代理' : null,
    officer.title && officer.title !== ROLE_NAMES[officer.role] ? officer.title : null,
    officer.corporationName ? `${officer.corporationName}代表人` : null
  ].filter(Boolean)
  return notes.length ? `${officer.name}（${notes.join('，')}）` : officer.name
}

// 某個角色的負責人：同角色多人用頓號接，沒有是 null（2026-11-16 起不讀舊的字串欄，見 useCompanyProfile 的 officers）
export function officersOf(detail: Pick<CompanyProfileDetail, 'officers'>, role: CompanyOfficer['role']): string | null {
  const people = detail.officers.filter(officer => officer.role === role).map(officerText)
  return people.length ? people.join('、') : null
}

const dash = (value: string | null | undefined) => value || '－'
const money = (value: number | null) => (value === null ? '－' : formatMoney(value))
// 特別股、私募是 0 的寫「無」
const shares = (value: number | null) => (value === null ? '－' : value === 0 ? '無' : `${formatSignificantDigits(value, 4)}股`)
export const sectorNameOf = (detail: CompanyProfileDetail) => (detail.sectorCode && SECTORS[detail.sectorCode]?.name) || null

function listingFact(detail: CompanyProfileDetail, today: string, left: string | null): FactItem {
  const market = MARKET_TEXT[detail.market ?? '']
  const years = fullYears(detail.listingDate, left ?? today)
  return { label: market?.date ?? '上市櫃日', value: dash(detail.listingDate), note: market && years !== null ? `${market.since} ${years} 年` : undefined }
}

function establishedFact(detail: CompanyProfileDetail, today: string): FactItem {
  const years = fullYears(detail.establishedDate, today)
  return { label: '成立日', value: dash(detail.establishedDate), note: years !== null ? `成立 ${years} 年` : undefined }
}

// 公司網站：字寫 website（裸網域），連結用 websiteUrl（兩所驗過的完整網址），是 http(s):// 開頭才做成連結；不自己補 https:// 或 www.
//（使用者 2026-11-11：「你這不要自己處理網址，交給數據中臺去處理」）。這是上游的字、直接進 href，所以 javascript: 之類的照舊只顯示文字
export const websiteHref = (website: string | null | undefined): string | undefined => (website && /^https?:\/\/\S+$/i.test(website) ? website : undefined)

// 指標速覽的卡片：固定 8 列，卡片不能比圖表卡高（index.vue 的 .stock-quick-view-page__facts）
export function profileCardFacts(detail: CompanyProfileDetail, today: string, left: string | null): FactItem[] {
  return [
    { label: '產業類股', value: dash(sectorNameOf(detail)) },
    listingFact(detail, today, left),
    establishedFact(detail, today),
    { label: '董事長', value: dash(officersOf(detail, 'chairman')) },
    { label: '總經理', value: dash(officersOf(detail, 'general_manager')) },
    { label: '實收資本額', value: money(detail.paidInCapitalNtd) },
    { label: '會計師事務所', value: dash(detail.auditingFirm) },
    { label: '公司網站', value: dash(detail.website), href: websiteHref(detail.websiteUrl) }
  ]
}

// 基本資料頁的四張表
// 股利發放頻率與股東會（2026-11-24）：上游給代碼，中文在這裡。不認得的頻率寫「－」，股東會的種類不認得就只寫日期
export const DIVIDEND_FREQUENCY_TEXT: Record<string, string> = { annual: '年配', semiannual: '半年配', quarterly: '季配' }
const MEETING_TYPE_TEXT: Record<string, string> = { regular: '常會', extraordinary: '臨時會' }
export function meetingText(meeting: { meetingDate: string; meetingType: string | null } | null): string {
  if (!meeting) return '－'
  const type = meeting.meetingType ? MEETING_TYPE_TEXT[meeting.meetingType] : undefined
  return type ? `${meeting.meetingDate}（${type}）` : meeting.meetingDate
}

export function profilePageFacts(detail: CompanyProfileDetail, today: string, left: string | null): Record<'company' | 'officers' | 'capital' | 'contact', FactItem[]> {
  return {
    company: [
      { label: '公司全名', value: dash(detail.companyFullName) },
      { label: '英文簡稱', value: dash(detail.englishShortName) },
      { label: '產業類股', value: dash(sectorNameOf(detail)) },
      { label: '市場', value: MARKET_TEXT[detail.market ?? '']?.name ?? '－', note: left ? `已${MARKET_TEXT[detail.market ?? '']?.left ?? '下市'}` : undefined },
      listingFact(detail, today, left),
      establishedFact(detail, today),
      { label: '統一編號', value: dash(detail.taxId) },
      ...(detail.foreignRegistrationCountryName ? [{ label: '註冊地', value: detail.foreignRegistrationCountryName }] : []),
      { label: '配息頻率', value: DIVIDEND_FREQUENCY_TEXT[detail.dividendFrequency ?? ''] ?? '－' },
      { label: '股東會', value: meetingText(detail.shareholderMeeting) },
      // 一整段原文：占滿整列（同 ETF 的收益分配）
      { label: '主要經營業務', value: dash(detail.mainBusiness), long: true }
    ],
    officers: [
      { label: '董事長', value: dash(officersOf(detail, 'chairman')) },
      { label: '總經理', value: dash(officersOf(detail, 'general_manager')) },
      { label: '發言人', value: dash(officersOf(detail, 'spokesperson')) },
      { label: '代理發言人', value: dash(officersOf(detail, 'deputy_spokesperson')) }
    ],
    capital: [
      { label: '實收資本額', value: money(detail.paidInCapitalNtd) },
      { label: '普通股股數', value: shares(detail.numberOfOrdinaryShares) },
      { label: '特別股', value: shares(detail.numberOfPreferenceShares) },
      { label: '私募股數', value: shares(detail.privatePlacementShares) },
      { label: '財報口徑', value: dash(detail.declaredDataTypeName) },
      { label: '會計師事務所', value: dash(detail.auditingFirm) },
      { label: '簽證會計師', value: dash([detail.auditor1, detail.auditor2].filter(Boolean).join('、')) }
    ],
    contact: [
      { label: '地址', value: dash(detail.address) },
      { label: '電話', value: dash(detail.phone) },
      { label: '傳真', value: dash(detail.faxNumber) },
      { label: '公司網站', value: dash(detail.website), href: websiteHref(detail.websiteUrl) },
      { label: '電子郵件', value: dash(detail.email) },
      { label: '股務代理', value: dash(detail.stockTransferAgency) },
      { label: '股務電話', value: dash(detail.transferAgencyPhone) },
      { label: '股務地址', value: dash(detail.transferAgencyAddress) }
    ]
  }
}

// 主要管理階層薪酬（2026-11-22，數據中台 B 批第 6 項；設計 https://claude.ai/artifact/BffXAybhLkibJSNAcRTDkz）：年報才有（FY，千元），
// 新到舊。金控沒有這張附註（missing_input，數據中台 2026-12-14～16 起改標 not_disclosed；只看有沒有值，兩個都一樣），整段不畫。答句寫最新有數字的那一年，占稅後淨利（虧損年度算不出來）、股份基礎給付有才寫。
// formatMoney 是自動匯入（scripts/check-company-profile.mjs 在 globalThis 頂替）
export interface KeyManagementYear {
  fiscalYear: number
  compensation: number
  shareBased: number | null
  ratio: number | null
  ratioReason: string | null
}

export function keyManagementYears(entries: MetricsHistoryEntry[]): KeyManagementYear[] {
  return entries.filter(entry => entry.values.keyManagementCompensation?.value != null).map(entry => ({
    fiscalYear: entry.fiscalYear,
    compensation: entry.values.keyManagementCompensation!.value!,
    shareBased: entry.values.keyManagementShareBasedPayment?.value ?? null,
    ratio: entry.values.keyManagementCompensationToNetIncome?.value ?? null,
    ratioReason: entry.values.keyManagementCompensationToNetIncome?.nullReason ?? null
  })).reverse()
}

export function keyManagementAnswer(years: KeyManagementYear[]): string | null {
  const latest = years[0]
  if (!latest) return null
  const money = (thousands: number) => formatMoney(thousands * 1000)
  return `${latest.fiscalYear} 年主要管理階層薪酬 ${money(latest.compensation)}${latest.ratio !== null ? `，占稅後淨利 ${latest.ratio.toFixed(2)}%` : ''}${latest.shareBased ? `；其中股份基礎給付 ${money(latest.shareBased)}` : ''}。`
}

// 員工一年領多少（2026-12-13，使用者「按照建議執行」）：公開資訊觀測站的非擔任主管職務之全時員工薪資資訊，數據中台的四支 FY 指標（元、人）。
// 每年 6 月底才公布前一年度，所以答句寫出年度。沒申報的公司（KY、興櫃、剛掛牌）一筆都沒有，整段不畫；中位數 2019 年度起才有（之前是
// not_in_filing_format，格子寫「不適用」）。表格新到舊，頭尾沒有人數也沒有平均數的年度不列，中間缺的年度留著寫原因
export interface StaffPayYear {
  fiscalYear: number
  count: MetricsHistoryPoint | null
  mean: MetricsHistoryPoint | null
  median: MetricsHistoryPoint | null
  // 男女分開的平均數與中位數：2025 年度起，實收資本額 100 億元以上的公司要申報，其他自願
  male: { mean: number | null; median: number | null }
  female: { mean: number | null; median: number | null }
}

export function staffPayYears(entries: MetricsHistoryEntry[]): StaffPayYear[] {
  const years = entries.map(entry => ({
    fiscalYear: entry.fiscalYear,
    count: entry.values.nonManagerialEmployeeCount ?? null,
    mean: entry.values.nonManagerialEmployeeSalaryMean ?? null,
    median: entry.values.nonManagerialEmployeeSalaryMedian ?? null,
    male: { mean: entry.values.nonManagerialMaleEmployeeSalaryMean?.value ?? null, median: entry.values.nonManagerialMaleEmployeeSalaryMedian?.value ?? null },
    female: { mean: entry.values.nonManagerialFemaleEmployeeSalaryMean?.value ?? null, median: entry.values.nonManagerialFemaleEmployeeSalaryMedian?.value ?? null }
  })).reverse()
  const filed = (year: StaffPayYear) => year.count?.value != null || year.mean?.value != null
  while (years.length && !filed(years[0]!)) years.shift()
  while (years.length && !filed(years[years.length - 1]!)) years.pop()
  return years
}

export function staffPayAnswer(years: StaffPayYear[]): string | null {
  const [latest, before] = years
  const count = latest?.count?.value
  const mean = latest?.mean?.value
  if (!latest || count == null || mean == null) return null
  const median = latest.median?.value
  const previous = before?.fiscalYear === latest.fiscalYear - 1 ? before.mean?.value : null
  const change = previous ? ((mean - previous) / previous) * 100 : null
  const changeText = change === null ? '' : Math.abs(change) < 0.005 ? '；平均跟前一年一樣' : `；平均比前一年${change > 0 ? '多' : '少'} ${Math.abs(change).toFixed(2)}%`
  return `${latest.fiscalYear} 年非主管全時員工 ${groupThousands(Math.round(count))} 人，平均薪資 ${formatMoney(mean)}${median != null ? `、中位數 ${formatMoney(median)}` : ''}${changeText}。`
}

// 男女各一句（2026-12-14，使用者「做成指標、加一句」）：只寫最新年度有值的，不另算比值、表格不加欄；一個也沒有就不寫，所以不寫原因
export function staffPayGenderText(years: StaffPayYear[]): string | null {
  const latest = years[0]
  if (!latest) return null
  const parts = ([['男性', latest.male], ['女性', latest.female]] as const)
    .filter(([, pay]) => pay.mean != null)
    .map(([label, pay]) => `${label}平均 ${formatMoney(pay.mean!)}${pay.median != null ? `、中位數 ${formatMoney(pay.median)}` : ''}`)
  return parts.length ? `${latest.fiscalYear} 年${parts.join('；')}。` : null
}

export function staffPayCell(point: MetricsHistoryPoint | null, money: boolean): { text: string; title: string | undefined } {
  if (point?.value != null) return { text: money ? formatMoney(point.value) : groupThousands(Math.round(point.value)), title: undefined }
  // no_filing 的長句講的是財報（沒有申報 XBRL），這份是公司另外申報的薪資資訊
  return { text: nullReasonShortText(point?.nullReason), title: point?.nullReason === 'no_filing' ? '這一年沒有申報這份薪資資訊' : nullReasonTitle(point) }
}
