import type { StatementType } from './financial-statement'
import type { PeriodNote } from './metrics-history'

// GET /stocks/:symbol/metric-provenance (業務中台 proxy of analysis-ts's own
// GET /companies/:symbol/metric-provenance). Lives in shared/ so server/utils/stock-data.ts's Nitro
// cache layer and the browser share one wire shape (same reason financial-statement.ts
// lives here).
export interface MetricProvenanceEntry {
  role: string
  // null：沒有期別的列，例如「上列各季末值的平均」、收盤價、月營收（2026-11-27 才照實寫成可以是 null：原本畫面印出一個孤零零的「Q」）
  fiscalYear: number | null
  // 2026-10-07 業務中台 f750e92：上游本來就可能是 null，業務中台 以前轉成 "null"／0／false，現在原樣傳 null
  fiscalQuarter: number | null
  // null：那一期的財報沒有這個科目、或由它算出來的平均（2026-10-21 實測 6741 的存貨與應付帳款）
  value: number | null
  type: 'statementField' | 'other'
  // Only present on `type: 'statementField'` — fieldKey exact-matches
  // GET /stocks/:symbol/financial-statement's own keys (analysis-ts's own guarantee, cross-
  // checked against that endpoint for every entry on their side), which is what lets
  // openProvenanceEntry() use it directly as a StockFinancialStatementTable.vue row key with no
  // second lookup table.
  statementType?: StatementType
  fieldKey?: string
  // Only present on `type: 'other'` (market price snapshots, share-count filings, etc.) — no
  // jump-to-source destination exists for these, just a plain description.
  sourceDescription?: string
}

export interface MetricProvenanceResponse {
  symbol: string
  metricCode: string
  found: boolean
  fiscalYear: number | null
  fiscalQuarter: number | null
  // 這份溯源描述的期別（Q／YTD／TTM／FY）。要的期別上游給不了時是別的期別、沒有列（2026-12-02 實測盈餘發放率要 FY 回 TTM）
  timeframe: string
  value: number | null
  entries: MetricProvenanceEntry[]
  // Non-null only when the full computation isn't itemized (e.g. SUE's 20-quarter stddev
  // sample) — explains the gap instead of silently showing a partial list with no context.
  methodologyNote: string | null
  // 這個數字的說明（換了會計準則、比較的那一季沒有重編），跟 metrics-history 那一格的 notes 同一種（2026-12-27）
  notes?: PeriodNote[]
}
