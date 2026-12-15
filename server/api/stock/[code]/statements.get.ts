import type { FinancialStatementResponse, StatementPeriod, StatementType, StockStatementsResponse } from '#shared/types/financial-statement'

// GET /api/stock/:code/statements[?period=2025Q4｜2025] — 三大報表的一期（只給年是全年，沒給就是各張的最新一期）與去年同期。三張最新一期的頁與三大財務報表頁都讀這一支
//（2026-09-19 SEO build；2026-12-15 起換期別也是，原本瀏覽器另外一張一張打業務中台）。冷讀 6 次上游、只申報半年報與年報的公司 10 次，暖的 0 次。
const STATEMENT_TYPES: StatementType[] = ['balanceSheet', 'incomeStatement', 'cashFlowStatement']

async function statementPair(code: string, type: StatementType, asked: StatementPeriod | null) {
  const read = (period: StatementPeriod | null, timeframe: FinancialStatementResponse['timeframe']) =>
    settle(cachedFinancialStatement(code, type, period?.year ?? null, period?.quarter ?? null, timeframe))
  // 資產負債表是那一天的餘額，沒有單季與累計之分
  const flow = type !== 'balanceSheet'
  let current = await read(asked, flow && asked?.fullYear ? 'YTD' : 'Q')
  // 損益表與現金流量表讀單季。只申報半年報與年報的期別（興櫃公司）推不出單季，上游回 found: false：改讀年初累計（上半年、全年）。
  // 2026-12-15 以前這裡沒有第二次，興櫃公司的這兩張表都寫「查無申報資料」
  if (current?.found === false && flow) {
    const cumulative = await read(asked, 'YTD')
    if (cumulative?.found !== false) current = cumulative
  }
  const period = asked ?? (current?.fiscalYear && current.fiscalQuarter ? { year: current.fiscalYear, quarter: current.fiscalQuarter } : null)
  // 去年同期照同一種讀：單季跟累計不能放在一起比
  const prior = current && period ? await read({ year: period.year - 1, quarter: period.quarter }, current.timeframe) : null
  return { current, prior }
}

export default defineEventHandler(async (event): Promise<StockStatementsResponse> => {
  const code = requireListedSymbol(event)
  const query = getQuery(event).period
  const match = /^(20[12]\d)(?:Q([1-4]))?$/.exec(String(query))
  if (query !== undefined && !match) throw createError({ statusCode: 400, statusMessage: 'period must be like 2025Q4 or 2025' })
  const asked = match && { year: Number(match[1]), quarter: Number(match[2] ?? 4), fullYear: !match[2] }

  const pairs = await Promise.all(STATEMENT_TYPES.map(type => statementPair(code, type, asked)))
  const found = pairs.find(pair => pair.current?.found)?.current
  return {
    symbol: code,
    period: asked ?? (found?.fiscalYear && found.fiscalQuarter ? { year: found.fiscalYear, quarter: found.fiscalQuarter } : null),
    statements: Object.fromEntries(STATEMENT_TYPES.map((type, index) => [type, pairs[index]])) as StockStatementsResponse['statements']
  }
})
