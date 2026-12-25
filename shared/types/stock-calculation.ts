export interface ScreenerCellValue {
  value: number | string | null
  fiscalYear?: number | null
  fiscalQuarter?: number | null
  yearMonth?: string | null
  isLowerBound?: boolean
}

// 個股頁「數字怎麼算出來的」的一列（GET /api/stock/:code/calculations）。values：一起算出來的幾個數字（KD 是 K 值、D 值），其他的只有一個；
// leadValue：溯源算的那一個，點開後對帳用
export interface StockCalculation {
  code: string
  timeframe: string
  label: string
  unit: string | null
  options?: { label: string; value: string | number }[]
  values: (number | string)[]
  leadValue: number | string
  // 數字後面寫「以上」（ScreenerCellValue 的同一個欄位）
  isLowerBound?: boolean
  fiscalYear: number | null
  fiscalQuarter: number | null
  yearMonth: string | null
}
