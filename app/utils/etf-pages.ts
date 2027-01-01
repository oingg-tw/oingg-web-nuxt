import type { EtfDistributionComposition } from '#shared/types/screener-detail'

// ETF 個別頁的面向（2026-10-18，使用者：「幫發想個別 etf 指標與圖表，類似現在股票那邊的架構」→ 提案第一批用現有資料做 1～6 加速覽首頁）。
// 側欄就是這份清單，順序是退休族看一檔 ETF 會問的順序：領多少 → 配的錢從哪來 → 除息後多久漲回來 → 被收多少費用 → 長期報酬 → 規模會不會
// 太小、有沒有人在跑 → 市價貴不貴過淨值 → 好不好買賣 → 是誰在持有。不做釘選：首頁（速覽）全部畫出來，自選沒有意義。
// 第二批（規模與受益人數、折溢價、持有人結構）2026-10-18 同日接上（業務中台 f667085）。
// 後綴改這裡要一起改 server/api/__sitemap__/hubs.get.ts 的清單（伺服器端讀不到 app/utils）
//
// 文案底線（投信投顧法）：只陳述數字，不寫推薦、便宜、貴；配息不等於報酬（收益平準金、資本利得都是本金的一部分）。
export const ETF_FACETS = [
  { key: 'overview', label: '指標速覽', suffix: '' },
  // 價格走勢（2027-01-01，使用者：「ETF個別頁面 沒有價格歷史?」）：資料自己一支（useEtfPrice），圖是 EtfPriceChart
  { key: 'price', label: '價格走勢', suffix: '/price' },
  { key: 'distributions', label: '配息', suffix: '/distributions' },
  { key: 'composition', label: '配息組成', suffix: '/distribution-composition' },
  { key: 'fill', label: '填息', suffix: '/distribution-fill' },
  { key: 'expenses', label: '費用', suffix: '/expenses' },
  { key: 'returns', label: '含息報酬率', suffix: '/returns' },
  { key: 'size', label: '規模與受益人數', suffix: '/size' },
  { key: 'premium', label: '折溢價', suffix: '/premium-discount' },
  { key: 'liquidity', label: '成交量', suffix: '/liquidity' },
  { key: 'holders', label: '持有人結構', suffix: '/holders' },
  // 基本資料（2026-11-21，使用者 11-12 從基金後台的資料集挑的）：經理人、保管機構、收益分配原文、風險等級，沒有圖
  { key: 'profile', label: '基本資料', suffix: '/profile' }
] as const

export type EtfFacetKey = typeof ETF_FACETS[number]['key']

// 風險等級寫成 RR1～RR5（投信投顧公會的寫法，使用者 11-12 定的）
export const etfRiskText = (level: number | null | undefined): string => (typeof level === 'number' ? `RR${level}` : '－')

// 沒有公會月報的那幾檔為什麼沒有規模、報酬率與費用（2026-12-24：ETF 名單改用每週的產品清單，新掛牌不必等月報，期貨 ETF 與已下市的也收）
const MONTHLY_REPORT_GAPS: Record<string, string> = {
  monthly_report_pending: '剛掛牌，投信投顧公會的月報還沒收錄',
  not_in_monthly_report_scope: '它是期貨信託基金，不在投信投顧公會的月報裡',
  before_monthly_report_coverage: '月報的資料從 2024 年 1 月起，它在那之前就下市了'
}
export const etfMonthlyGap = (reason: string | null | undefined): string | null => (reason ? MONTHLY_REPORT_GAPS[reason] ?? '投信投顧公會的月報沒有這一檔' : null)

export const etfFacetPath = (code: string, key: EtfFacetKey) => `${etfPath(code)}${ETF_FACETS.find(facet => facet.key === key)!.suffix}`

// ETF 篩選結果表的一格連到這檔那個面向的頁（2026-10-30，使用者要篩選每一格都能點進對應的頁）。基本資料那幾欄（成立年數、市場、基金類型…）
// 不在這裡：整列本來就連到速覽
const FIELD_FACETS: [RegExp, EtfFacetKey][] = [
  [/^(aum|holders|custodyAccountCount|custodyAccountCountMonthlyChangeRate|netFlow|dcaAmount|dcaAccountCount|marketShareRate|statutoryAumThreshold|belowStatutoryThreshold)$/, 'size'],
  [/^(close|tradeDate)$/, 'price'],
  [/^(nav|navDate|premiumDiscountPct)$/, 'premium'],
  // 風險等級（2026-11-21）連到基本資料，日期與其他集保欄位都在那一頁
  [/^riskLevel$/, 'profile'],
  [/^(return|annualizedReturn|annualReturnHistory)/, 'returns'],
  [/^(trailing12MonthDistributionYieldPct|distributionFrequency|exDividendMonths)$|^nextDividend/, 'distributions'],
  [/^(expenseRatio|trailing12MonthExpenseRatio)|FeeRate(\d{4})?$|^(commissionRate|transactionTaxRate)(\d{4})?$/, 'expenses']
]
export const etfFieldFacet = (field: string): EtfFacetKey | null => FIELD_FACETS.find(([pattern]) => pattern.test(field))?.[1] ?? null

// 配息組成的五個來源（投信公告的預估比例），順序同公告
export const ETF_DISTRIBUTION_PARTS = [
  { key: 'dividendIncomePct', name: '股利所得' },
  { key: 'interestIncomePct', name: '利息所得' },
  { key: 'incomeEqualizationPct', name: '收益平準金' },
  { key: 'realizedCapitalGainPct', name: '已實現資本利得' },
  { key: 'otherIncomePct', name: '其他' }
] as const

// 圖上小到看不見的來源併進「其他」（2026-11-20 起的組成圖規則，見 metric-composition.ts 的 foldSmallLayers）；表格照列五欄
export const ETF_DISTRIBUTION_OTHERS: Record<string, string> = Object.fromEntries(ETF_DISTRIBUTION_PARTS.filter(part => part.key !== 'otherIncomePct').map(part => [part.name, '其他']))

export const hasEtfComposition = (composition: EtfDistributionComposition | null): composition is EtfDistributionComposition =>
  !!composition && ETF_DISTRIBUTION_PARTS.some(part => composition[part.key] !== null)

// 上游報酬率欄位（投信投顧公會基金月報），短到長。近 2 年是公會獨有、先藏（SITCA_ONLY_ETF_FIELDS，2026-11-23）：報酬率頁的表與圖都不列，
// 不然會是一列「－」，看起來像沒資料
export const ETF_RETURN_FIELDS = ([
  { field: 'return3m', label: '近3月' },
  { field: 'return6m', label: '近6月' },
  { field: 'returnYtd', label: '今年以來' },
  { field: 'return1y', label: '近1年' },
  { field: 'return2y', label: '近2年' },
  { field: 'return3y', label: '近3年' },
  { field: 'return5y', label: '近5年' },
  { field: 'return10y', label: '近10年' }
] as const).filter(item => !SITCA_ONLY_ETF_FIELDS.has(item.field))

// 費率拆解（上游 /etfs/{代號} 的各項費率，%）
export const ETF_FEE_FIELDS = [
  { field: 'managementFeeRate', label: '經理費' },
  { field: 'custodianFeeRate', label: '保管費' },
  { field: 'guaranteeFeeRate', label: '保證費' },
  { field: 'otherFeeRate', label: '其他費用' },
  { field: 'commissionRate', label: '交易手續費' },
  { field: 'transactionTaxRate', label: '交易稅' },
  // 參與券商申購買回時付給基金的交易費，SITCA 的總費用率是「扣掉」它（sitca-ts 2026-10-21：合計＝手續費＋交易稅－這一項＋經理費＋保管費＋保證費＋其他）
  { field: 'etfTradingFeeRate', label: 'ETF 申購買回交易費', note: '從總費用率扣除' }
] as const

export const etfYuan = (value: number | null | undefined) => (value === null || value === undefined ? '－' : `${formatSignificantDigits(value, 4)} 元`)
// 一次配息的金額（2026-11-25 數據中台 16cbf9d：2019 年以前讀公開資訊觀測站）。2019 年以前沒有金額的是 0080、0081 2015-12-10 與 008201
// 2017-12-28：公開資訊觀測站只有參考匯率換算的台幣金額，不拿來頂（數據中台建議的寫法）；之後沒有金額的是還沒公告
export const etfDistributionText = (event: { exDividendDate: string; distributionPerUnit: number | null }) =>
  event.distributionPerUnit !== null ? etfYuan(event.distributionPerUnit) : event.exDividendDate < '2019-01-01' ? '金額不在公開資訊觀測站範圍' : '金額待公告'
export const etfPct = (value: number | null | undefined) => (value === null || value === undefined ? '－' : minusSign(`${value.toFixed(2)}%`))
