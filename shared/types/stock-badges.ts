// GET /stocks/{symbol}/badges（業務中台原樣轉送數據中台對一家公司的徽章評定）。只有 /stock/{code}/margins 的三率三升在讀，型別只寫它讀的
export interface StockBadgeEntry {
  metricCode: string
  // 沒有值是 null（2026-10-07 業務中台 f750e92 起原樣傳）
  value: number | null
  passed: boolean | null
  knowledgeDate: string | null
}

export interface StockBadges {
  categories: { badges: StockBadgeEntry[] }[]
}
