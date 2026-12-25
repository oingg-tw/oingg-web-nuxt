// 金融卡片要讀的型錄指標與期別（2026-11-29）：伺服器照這張表讀 metrics-history 的最新一期（cachedFinancialCard），
// 畫面的列在 app/utils/financial-profile.ts 照代碼取。集團資本適足率只有半年報、年報有，最新一期往前找有值的那一季
export const FINANCIAL_METRIC_FIELDS: Record<'Q' | 'TTM', readonly string[]> = {
  Q: ['groupCapitalAdequacyRatio', 'bankCarRatio', 'bankNplRatio', 'bankNplCoverageRatio', 'bankLoanToDepositRatio'],
  TTM: ['roe', 'bankCreditCostRatio', 'bankCostToIncomeRatio']
}
