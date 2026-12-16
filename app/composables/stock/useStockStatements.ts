import type { FinancialStatementResponse, StatementPeriod, StatementType, StockStatementsResponse } from '#shared/types/financial-statement'
// 三大報表的一期（/api/stock/:code/statements，每張配去年同期）、欄名、問句與答句。三張最新一期的頁（StockStatementPage）與可以換期別的
// 三大財務報表頁共用：period 給了就讀那一期、換了就重讀（新的到之前留著原本那一份），沒給是最新一期。
//
// lazy（2026-10-23，換頁延遲）：瀏覽器裡換頁不等報表，呼叫端讀 pending 畫骨架；伺服器照樣等。單張報表頁開；三大財務報表頁不開，它的期別
// 選單靠這份資料決定預設期別
export async function useStockStatements(code: Ref<string>, shortName: Ref<string>, options: { lazy?: boolean; period?: Ref<StatementPeriod | null> } = {}) {
  const asked = computed(() => {
    const period = options.period?.value
    return period ? `${period.year}${period.fullYear ? '' : `Q${period.quarter}`}` : undefined
  })
  const key = computed(() => `stock-statements-${code.value}-${asked.value ?? 'latest'}`)
  const statementsData = useAsyncData<StockStatementsResponse | null>(
    key,
    async () => {
      const symbol = code.value
      if (!symbol) return null
      return readOrNull($fetch<StockStatementsResponse>(`/api/stock/${symbol}/statements`, { query: { period: asked.value }, retry: 0, timeout: BUSINESS_REQUEST_TIMEOUT_MS }), 'stock-statements')
    },
    { default: () => null, lazy: options.lazy ?? false }
  )

  // 讀取失敗（2026-10-11）：請求出錯（4xx 由 readOrNull 變成 null，不算），或任一張報表的 current 是 null（伺服器逐張 settle 失敗；found:false 才是真的沒申報）
  const readFailed = computed(() => {
    if (!code.value || statementsData.status.value === 'pending') return false
    const payload = statementsData.data.value
    return !!statementsData.error.value || !!payload && Object.values(payload.statements).some(pair => pair.current === null)
  })
  // 必須在 await 之前（2026-10-12 修，同 useStockPageDigest）：await 之後沒有元件的作用範圍，監聽不會綁在頁面上、離開也不會清掉
  watchLoadFailure(key, () => statementsData.error.value ?? readFailed.value, () => statementsData.refresh())

  await statementsData

  const statements = computed(() => statementsData.data.value)
  // 這一份是哪一期；一張都沒申報過是 null
  const period = computed(() => statements.value?.period ?? null)

  function statementOf(statementType: StatementType): { current: FinancialStatementResponse | null; prior: FinancialStatementResponse | null } {
    return statements.value?.statements[statementType] ?? { current: null, prior: null }
  }

  // 損益表與現金流量表是單季的數字；選全年是整年的，只申報半年報與年報的公司（興櫃）是年初累計，照那一份自己說的
  const isCumulative = (statementType: StatementType) =>
    statementType !== 'balanceSheet' && (!!period.value?.fullYear || statementOf(statementType).current?.timeframe === 'YTD')

  function labelsOf(statementType: StatementType): { current: string; prior: string } {
    if (!period.value) return { current: '當期', prior: '去年同期' }
    const { year, quarter } = period.value
    const cumulative = isCumulative(statementType)
    return { current: statementPeriodLabel(year, quarter, statementType, cumulative), prior: statementPeriodLabel(year - 1, quarter, statementType, cumulative) }
  }

  // One question per statement. 答句三個數字（2026-11-06，使用者：「卡片之前的文字描述過多了，會失焦」：原本四個科目各帶去年同期的金額，一段兩百多字，
  // 每一格都在下面的表裡）：「營業收入 1.27兆元（年增 36.05%）、稅後淨利 7,068億元（年增 77.81%）、每股盈餘 27.25 元（年增 77.41%）。」
  function line(statementType: StatementType, key: string, label: string, unit: '千元' | '元' = '千元'): string | null {
    const { current, prior } = statementOf(statementType)
    const now = current?.found ? current.statement?.[key] : null
    if (now === null || now === undefined) return null
    const before = prior?.found ? prior.statement?.[key] : null
    const amount = (value: number) => (unit === '元' ? `${formatStatementAmount(value)} 元` : formatMoney(value * 1000))
    const yearAgo = yearAgoClause(now, before, statementChangePercent(now, before), amount)
    return `${label} ${amount(now)}${yearAgo ? `（${yearAgo}）` : ''}`
  }
  // 現金流量寫流入或流出，不寫年增：基期是負數時，增減的正負號讀不出方向
  function flowLine(key: string, label: string): string | null {
    const { current } = statementOf('cashFlowStatement')
    const now = current?.found ? current.statement?.[key] : null
    if (now === null || now === undefined) return null
    return `${label}淨現金${now < 0 ? '流出' : '流入'} ${formatMoney(Math.abs(now) * 1000)}`
  }

  // 「2026 年第 3 季」；累計的寫「2026 年上半年累計」「2025 年全年累計」（詞彙表 2026-11-16：不寫「第 4 季累計」，確定是年報文件才寫「年報」）
  function flowPeriod(statementType: StatementType): string {
    if (!period.value) return '最新一季'
    const { year, quarter } = period.value
    const name = isCumulative(statementType) ? { 2: '上半年', 4: '全年' }[quarter] : undefined
    return name ? `${year} 年${name}累計` : `${year} 年第 ${quarter} 季${isCumulative(statementType) ? '累計' : ''}`
  }

  const statementQuestions = computed<Record<StatementType, string>>(() => ({
    incomeStatement: `${shortName.value} ${flowPeriod('incomeStatement')}的損益表：營收與淨利多少？`,
    balanceSheet: `${shortName.value} ${period.value ? labelsOf('balanceSheet').current : '最新一季'}的資產負債表：資產、負債與權益多少？`,
    cashFlowStatement: `${shortName.value} ${flowPeriod('cashFlowStatement')}的現金流量表：營業現金流多少？`
  }))

  const statementAnswers = computed<Record<StatementType, string | null>>(() => ({
    incomeStatement: joinClauses([line('incomeStatement', 'revenue', '營業收入'), line('incomeStatement', 'profit_loss', '稅後淨利'), line('incomeStatement', 'basic_earnings_loss_per_share', '每股盈餘', '元')]),
    balanceSheet: joinClauses([line('balanceSheet', 'assets', '資產總計'), line('balanceSheet', 'liabilities', '負債總計'), line('balanceSheet', 'equity', '權益總計')]),
    cashFlowStatement: joinClauses([flowLine('cash_flows_from_used_in_operating_activities', '營業活動'), flowLine('net_cash_flows_from_used_in_investing_activities', '投資活動'), flowLine('cash_flows_from_used_in_financing_activities', '籌資活動')])
  }))

  return { period, statementOf, isCumulative, labelsOf, statementQuestions, statementAnswers, readFailed, pending: statementsData.pending }
}
