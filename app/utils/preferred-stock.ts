import type { IssuerCreditRating, PreferredStockEntry } from '#shared/types/screener-detail'

// 特別股個別頁的面向（2026-10-18，使用者：「我要的不是專區，我要的是特別股的個別瀏覽頁 可以透過 sidebar 切換不同面向」）。同一檔的四頁共用
// 一個側欄，順序是退休族看一檔特別股會問的順序：領多少 → 會不會被收回、買貴了會怎樣 → 實際配了多少 → 權利條款。前一版做成跨 28 檔的
// 專區（七項側欄），已經拆掉；28 檔的清單就是 /screener/preferred。
//
// 文案底線（投信投顧法）：只陳述數字與條款，不寫安全、推薦、便宜、貴；特別股不保本。上游的 null 是「未知」不是「沒有」。
export const PREFERRED_FACETS = [
  { label: '股息與殖利率', suffix: '' },
  { label: '收回條款與溢價', suffix: '/redemption' },
  { label: '實際配息紀錄', suffix: '/dividends' },
  { label: '權利條款', suffix: '/terms' }
] as const

export type PreferredFacetLabel = typeof PREFERRED_FACETS[number]['label']

// 特別股篩選結果表的一格連到這檔那個面向的頁（2026-10-30）。股息與殖利率那幾欄不在這裡：整列本來就連到第一頁
const FIELD_FACETS: Record<string, typeof PREFERRED_FACETS[number]['suffix']> = {
  ytwPct: '/redemption', issuePrice: '/redemption', premiumRatePct: '/redemption',
  exDividendMonths: '/dividends', cashDividendYears: '/dividends', cashDividendSkipped: '/dividends',
  nextDividendEventDate: '/dividends', nextDividendEventKind: '/dividends', nextDividendCashPerShare: '/dividends',
  issuerCreditRatingText: '/terms', hasIssuerCreditRating: '/terms',
  cumulativeDividend: '/terms', participatingExcessDividend: '/terms', liquidationPreference: '/terms', votingRights: '/terms', convertible: '/terms',
  redeemable: '/terms', issueDate: '/terms', market: '/terms'
}
export const preferredFieldPath = (code: string, field: string): string | null =>
  FIELD_FACETS[field] === undefined ? null : `${preferredStockPath(code)}${FIELD_FACETS[field]}`

export const preferredFacetItems = (code: string) =>
  PREFERRED_FACETS.map(facet => ({ label: facet.label, to: `${preferredStockPath(code)}${facet.suffix}` }))

export const preferredPct = (value: number | null | undefined) => (value === null || value === undefined ? '－' : minusSign(`${value.toFixed(2)}%`))
export const preferredYuan = (value: number | null | undefined) => (value === null || value === undefined ? '－' : `${groupThousands(Number(value.toFixed(4)))} 元`)
// 上游 null ＝ 未知（條款表 2026-09-08 起是快照，之後新發行的整列都是 null）
// 評等機構的簡稱（2026-10-31）：篩選表放不下 MOPS 的全名（「澳洲商惠譽國際信用評等股份有限公司臺灣分公司」）。惠譽有兩家：國際尺度的
// Fitch Ratings 與台灣尺度的臺灣分公司（評等帶 (twn)），簡稱分開。對不到的照原文
const RATING_AGENCIES: [RegExp, string][] = [
  [/中華信用評等/, '中華信評'],
  [/惠譽.*臺灣分公司/, '惠譽台灣'],
  [/^Fitch/i, '惠譽'],
  [/^Standard & Poor/i, '標普'],
  [/^Moody/i, '穆迪'],
  [/^Japan Credit Rating/i, 'JCR'],
  [/^Rating and Investment/i, 'R&I']
]
export const ratingAgencyShort = (name: string) => RATING_AGENCIES.find(([pattern]) => pattern.test(name))?.[1] ?? name
// MOPS 用「無」表示沒有這一項
export const ratingValue = (value: string | null) => (value && value !== '無' ? value : null)
// 評等寫上公布的年份（2026-12-03，使用者選 A）：公開資訊觀測站的信評專區只收公司自己申報的，很多公司後來沒有再申報（富邦金最新一筆
// 是 2021 年、國泰金 2015 年），不寫年份會被當成現在的評等
export const ratingYear = (rating: IssuerCreditRating) => rating.announcementDate.slice(0, 4)
// 篩選表的一格：每家機構最新的長期評等（使用者 2026-10-31 同意的寫法「中華信評 twAA+；惠譽 A」，12-03 起帶年份「中華信評 twAA+（2021）」）
export const issuerRatingsText = (ratings: IssuerCreditRating[]) =>
  ratings.map((rating) => {
    const value = ratingValue(rating.longTermRating) ?? ratingValue(rating.shortTermRating)
    return `${ratingAgencyShort(rating.ratingAgency)} ${value ? `${value}（${ratingYear(rating)}）` : '－'}`
  }).join('；') || null
// 原文出處的連結（2026-12-03，使用者：「是公開資料網站抓的話希望可以附上直接連結」）：每筆是那一年的清單，同一年的幾筆是同一個網址，只留一個；
// 還沒帶值（null）或不是 http(s) 的不列
export function ratingSources(ratings: IssuerCreditRating[]): { href: string; year: string }[] {
  const sources = new Map<string, string>()
  for (const rating of ratings) {
    const href = websiteHref(rating.sourceUrl)
    if (href && !sources.has(href)) sources.set(href, ratingYear(rating))
  }
  return [...sources].map(([href, year]) => ({ href, year })).sort((a, b) => a.year.localeCompare(b.year))
}
// 最新一筆公布超過一年：發行公司之後沒有再申報到專區（信評機構通常每年至少複評一次）。回傳那一年，還沒過一年是 null；today 是台北日期
export function staleRatingYear(ratings: IssuerCreditRating[], today: string): string | null {
  const latest = ratings.map(rating => rating.announcementDate).sort().at(-1)
  return latest && latest < `${Number(today.slice(0, 4)) - 1}${today.slice(4)}` ? latest.slice(0, 4) : null
}

export const preferredYesNo = (value: boolean | null, yes: string, no: string) => (value === null ? '未知' : value ? yes : no)

// 收回殖利率假設的收回時點，用讀者的話說（上游的列舉見 PreferredStockEntry.ytcAssumption）
export const YTC_ASSUMPTION_TEXT: Record<string, string> = {
  past_redemption_date_assumed_next_period: '已過最早可收回日，假設下一期收回',
  scheduled_redemption_date: '假設在最早可收回日收回',
  no_scheduled_redemption_date_assumed_next_period: '條款沒寫收回日，假設下一期收回'
}

// 最早可收回日相對今天：已過（發行公司還沒收回）／還沒到／不可收回或未知
export function redemptionStatus(entry: PreferredStockEntry, today: string): 'passed' | 'upcoming' | 'none' {
  if (!entry.redeemable || !entry.redemptionDate) return 'none'
  return entry.redemptionDate <= today ? 'passed' : 'upcoming'
}
