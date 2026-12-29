// Wire shapes of 業務中台's GET /stocks/:symbol/metrics-history, shared by the app composables
// (useMetricsHistory.ts re-exports these) and the Nitro cache layer (server/utils/stock-data.ts).
// Lives under shared/ because server code can't import an app composable's types without pulling
// the composable's own auto-imported runtime names (useState/ref/watch) into the server type
// program — see the 2026-09-19 SEO build's Phase 0 notes in the plan file.

// 每一期的說明（2026-11-21，數據中台 c28cc6e，使用者 11-12 說「好」）：只有營業費用五支、三率、每股營業利益與其他收益及費損淨額帶 notes。
// 一則是代碼加參數，句子網站寫（periodNoteText，app/utils/metric-null-reason.ts）
export interface PeriodNote {
  code: string
  // operating_expense_not_itemized：total_only／other_expense_items／components_do_not_add_up／financial_industry_format，金額千元。
  // prior_year_quarter_not_restated：公司為什麼重編（metric-null-reason.ts 的 RESTATED_FOR），看不出來是 null
  reason?: string | null
  unitemizedAmount?: number | null
  // large_net_other_income_expenses：其他收益及費損淨額（千元）、占營收 %（營收 ≤ 0 是 null）、營業利益率是否高過毛利率
  amount?: number | null
  ratioToRevenue?: number | null
  operatingMarginAboveGrossMargin?: boolean
  // financial_report_corrected／financial_report_restated（那一期的財報更正、重編）、monthly_revenue_corrected（月營收更正）：公告日 YYYY-MM-DD
  announcementDate?: string
  // accounting_standard_changed：換了哪一個會計準則（ifrs_17）
  standard?: string
  // trailing_quarters_before_restatement（近四季）：還是重編前數字的那幾季，與公司從哪一期起重編。prior_year_quarter_not_restated 也用 quarters：
  // 單季是拿來比、還是原本申報數字的第四季；近四季是從重編後的全年扣掉的第一～三季
  quarters?: { fiscalYear: number; fiscalQuarter: number }[]
  restatedFrom?: { fiscalYear: number; fiscalQuarter: number }
}

// 沒有申報的期別（數據中台 A 批，2026-11-22）：no_filing 沒有申報 XBRL 財報、unsupported_format 財報格式還讀不到。
// 回應最上層的 absentPeriods，期別本身不在 entries 裡；withPeriodFacts（shared/utils/metrics-history.ts）把它補成帶原因的空格
export interface AbsentPeriod {
  fiscalYear: number
  fiscalQuarter: number | null
  nullReason: string
}

export interface MetricsHistoryPoint {
  value: number | null
  nullReason: string | null
  knowledgeDate: string
  knowledgeDateIsFallback: boolean
  // 數到資料起點或定義的上限，實際可能更多（連續獲利、連續配息年數等四支，2026-12-25）：數字後面寫「以上」。只有 true 時才有
  isLowerBound?: boolean
  notes?: PeriodNote[]
  // 金控的逾期放款比率、備抵呆帳覆蓋率是旗下哪幾家銀行的數字（數據中台 b839dcc，只有這兩支有）；純銀行是 []
  bankNames?: string[]
}

export interface MetricsHistoryEntry {
  fiscalYear: number
  // 2026-10-07 業務中台 f750e92：上游本來就可能是 null，業務中台 以前轉成 "null"／0／false，現在原樣傳 null（FY 列以前出來是 Q0）
  fiscalQuarter: number | null
  // A metricCode with zero backfilled data for this specific period comes back as bare JSON
  // `null` for that key (not an object, not a missing key) — 業務中台 2026-09-10.
  values: Record<string, MetricsHistoryPoint | null>
  // 那一期的財報更正、重編（數據中台 A 批，2026-11-22；FY 是第四季的）。只在 業務中台 的回應上，withPeriodFacts 把它併進每一格的 notes
  notes?: PeriodNote[]
  // 那一期財報第一次公布的日子，之後更正不會變；公司沒有自己申報那一期是 null。同上，withPeriodFacts 把它寫進每一格的 knowledgeDate
  firstPublishedDate?: string | null
}

// 業務中台's public query key for this is still literally `basis` (its own external contract),
// while every identifier in this app says timeframe — see useMetricsHistory.ts's own comment.
// N 年期（3Y_FY…，2026-12-09 數據中台 dbff04cd）：只差年數的成長率、保障倍數合成一支之後的期別，跟 FY 一樣一年一筆
export type MetricsHistoryTimeframe = 'Q' | 'TTM' | 'FY' | `${number}Y_FY`

// One cached/served series: the request that produced it (so a consumer can key a cache with it)
// plus 業務中台's ascending "last N periods" entries and the total periods it has for these codes.
export interface MetricsHistorySeries {
  timeframe: MetricsHistoryTimeframe
  codes: string[]
  limit: number
  entries: MetricsHistoryEntry[]
  total: number
}
