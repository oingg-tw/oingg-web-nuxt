// Shared screener types. The actual search path is now useScreenerPresets() (every
// screener tab is backed by a saved preset, run via GET /screener/presets/{id}/run) —
// these are just the pieces both that composable and the /filters-driven UI need.

export interface FilterCriterion {
  field: string
  min: number | null
  max: number | null
  exclude: boolean
  // 類別型條件（特別股、ETF，2026-10-15）：有 values 就是「包含／排除這些項目」，min／max 不看。普通股不會有
  values?: (string | number)[]
}

export interface ScreenerResultColumn {
  field: string
  metricName: string
  fieldName: string
  // 真正的單位（"%"／"元"／"分"…）由 業務中台 2026-09-09 起提供；之前每個欄位都是 unit: null，各處才長出自己寫死的單位表，現在都讀這裡。
  unit: string | null
}

// 2026-08-31 起 values[field] 是這個物件而不是字串：knowledgeDate 是這個數字所描述的申報期／交易日（不是查詢時間），同一回應
// 裡不同公司的同一欄可以是不同日期（某家還沒申報），不是 bug。2026-09-08 起一律是 "YYYY-MM-DD"（之前季報類指標給 "26Q2"）；
// 這裡只當不透明的顯示字串，不解析。
// value 是 string | null（2026-09-02 實測 POST /screener/values 會回 {value: null, knowledgeDate: ...}，跟整筆缺席不同）。
// 2026-09-14（analysis-ts，適用 POST /screener、GET /screener/ranking、POST /screener/values）：asOfDate 改名 knowledgeDate、
// 新增 nullReason（missing_input／zero_or_negative_denominator／not_applicable_industry／insufficient_history，同 metrics-history），
// 讓「不適用」跟一般缺資料分得開。注意 nullReason: null 可能是「有值」也可能是「從沒算過」——只信非 null 的 nullReason。
// 2026-10-23（analysis-ts 789ba5e1、業務中台 a52f7b5）起每格帶數字屬於哪一期，2026-11-04 從 fiscalPeriod 字串拆成 fiscalYear、
// fiscalQuarter（季）與 yearMonth（月頻，"2026-09"）；逐日、窗口型、即時屬性與業務中台自己補的欄位都是 null。畫面上的資料時間用它們
// （cellPeriodText），沒有才寫 knowledgeDate
export interface ScreenerFieldValue {
  value: string | number | null
  knowledgeDate: string
  nullReason: string | null
  fiscalYear?: number | null
  fiscalQuarter?: number | null
  yearMonth?: string | null
  // 數到資料起點或定義的上限，實際可能更多（連續獲利、連續配息年數等四支，2026-12-25）：數字後面寫「以上」。只有 true 時才有
  isLowerBound?: boolean
}

// 多值的格子（除權息月份）：上游原本寫成「7、8」，數據中台 2026-11-03 起改送整數陣列 [7, 8]。站內照舊連成「、」的文字（同 ETF、
// 特別股的 toRow），顯示、排序、複製都只有一種。普通股的結果列（useScreenerPresets 的 withName）與觀察清單讀進來時各換一次
export type UpstreamFieldValue = Omit<ScreenerFieldValue, 'value'> & { value: ScreenerFieldValue['value'] | (string | number)[] }
export const joinedCell = (cell: UpstreamFieldValue | null | undefined): ScreenerFieldValue | null =>
  cell ? { ...cell, value: Array.isArray(cell.value) ? cell.value.join('、') || null : cell.value } : null

export interface ScreenerResultRow {
  symbol: string
  name: string
  // Keyed by the same `field` string as ScreenerResultColumn.field — can be absent (the whole
  // entry null) for a field never computed for this company, distinct from an entry that
  // exists but whose own .value is null (see ScreenerFieldValue's own comment) — both render
  // the same "－" in practice, but are different states on the wire.
  values: Record<string, ScreenerFieldValue | null>
}
