// Wire shape of 業務中台's GET /stocks/:symbol/financial-statement (read by server/utils/stock-data.ts). Since 2026-10-10
// （analysis-ts 2c／業務中台 0ae2627）the period is a WESTERN integer fiscalYear plus integer fiscalQuarter
// （was the 民國 string year/season）; both are null on found:false. Omitting them on the request
// returns the latest filing.

export type StatementType = 'balanceSheet' | 'incomeStatement' | 'cashFlowStatement'

export interface FinancialStatementResponse {
  symbol: string
  statementType: StatementType
  // 損益表與現金流量表的數字是哪一種：Q 單季（上游的預設）、YTD 年初累計；資產負債表是那一天的餘額，兩種一樣
  timeframe: 'Q' | 'YTD'
  fiscalYear: number | null
  fiscalQuarter: number | null
  fiscalPeriodEndDate: string | null
  found: boolean
  // 新台幣千元（每股盈餘那兩個科目是元）；沒有這個科目是 null
  statement: Record<string, number | null> | null
}

// GET /stocks/:symbol/financial-statement-history（2026-11-20）：同一張報表的最近 limit 季，由舊到新，每期同上；缺的季 found:false、季別連續，
// 一季都沒有是空陣列
export interface FinancialStatementHistoryResponse {
  symbol: string
  statementType: StatementType
  timeframe: string
  entries: FinancialStatementResponse[]
}

export interface StatementPeriod {
  year: number
  quarter: number
  // 全年：損益表與現金流量表是整年的數字，不是第 4 季單季的（quarter 是 4）
  fullYear?: boolean
}

// server/api/stock/[code]/statements.get.ts：一期的三張報表，每張配去年同期
export interface StockStatementsResponse {
  symbol: string
  // 指定的那一期，沒指定就是最新一期；一張都沒申報過是 null
  period: StatementPeriod | null
  statements: Record<StatementType, { current: FinancialStatementResponse | null; prior: FinancialStatementResponse | null }>
}
