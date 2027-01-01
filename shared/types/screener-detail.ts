import type { DividendFillEvent } from './dividend-history'
import type { DividendYieldPoint } from './stock-dividend-yield-history'

// 兩種個別頁的資料形狀（2026-10-15 三組篩選重新設計；2026-10-18 搬到 /etf/{代號}、/preferred/{代號}）。
// 伺服器端的 /api/etf/:code、/api/preferred/:code 回這個，頁面在 SSR 就有內容。

export type EtfValue = string | number | boolean | null

// GET /etfs/:symbol（業務中台 045159d）。values 是 /etf-screener/filters 的全部欄位；trackingIndex 主動式是 null
// fundName／companyName／category 沒有值原本是 ""，業務中台第 3 批起是 null：讀的地方用 || 兩種都當沒有
export interface EtfDetail {
  symbol: string
  fundName: string | null
  // 簡稱（發行投信是 issuerName）
  companyName: string | null
  // 剛掛牌、早年下市的可能還沒有（2026-12-29：00422A、0054）
  issuerName: string | null
  // 2026-11-24（數據中台、業務中台轉）：發行投信的 MOPS 代號（A＋5 碼，投信 logo 的鍵）；公開說明書在公開資訊觀測站電子文件系統的入口頁與
  // 資料年月（使用者「公開說明書連結要接上並顯示給用戶」）；PCF（申購買回清單）在投信網站的頁面（使用者「加連結」）。只給 http(s)，沒有是 null
  issuerCode?: string | null
  prospectusUrl?: string | null
  prospectusYearMonth?: string | null
  pcfUrl?: string | null
  category: string | null
  trackingIndex: string | null
  // 月報年月 "YYYY-MM"；下市的是它最後一期。沒有月報是 null，原因在 monthlyReportNullReason（數據中台 2026-12-24，讀者先行，見 etfMonthlyGap）
  yearMonth: string | null
  monthlyReportNullReason?: string | null
  // 已經下市的才有最後成交日，看它不看 delistingDate：兩所都沒有公布 ETF 的下市日，查得到時才有（同一天，讀者先行）
  lastTradeDate?: string | null
  delistingDate?: string | null
  // 集保戶數與月增率的年月（集保結算所，2026-12-14 起；跟月報誰先出不一定，見 etfFieldMonth）
  custodyYearMonth?: string | null
  // feeHistory、annualReturnHistory 是陣列，其他都是單一值
  values: Record<string, EtfValue | AnnualReturnYear[] | EtfFeeYear[]>
  // 集保（基金資訊觀測站）的基金基本資料（2026-11-21）；集保還沒收錄的新 ETF 是 null。asOfDate 也是 values.riskLevel 的日期
  fundProfile?: { asOfDate: string; manager: string | null; custodianBank: string | null; distributionRule: string | null; investRegion: string | null; investTarget: string | null } | null
}

// 逐年的每一項費用率（2027-01-01，數據選股中台 feeHistory；使用者：「ETF 費用欄位 需要有自己的選項 可以自己設定看哪一年的費用」），
// 由舊到新；那一年沒公布的是 null
export interface EtfFeeYear {
  year: number
  expenseRatio: number | null
  managementFeeRate: number | null
  custodianFeeRate: number | null
  guaranteeFeeRate: number | null
  otherFeeRate: number | null
  commissionRate: number | null
  transactionTaxRate: number | null
  etfTradingFeeRate: number | null
}

// 各年度報酬率（數據中台 annualReturnHistory，2026-11-23）：FundClear 公布的日曆年度含息報酬率，由舊到新、只列有值的年份
export interface AnnualReturnYear {
  year: number
  returnPct: number
}

export interface EtfDistributionComposition {
  dividendIncomePct: number | null
  interestIncomePct: number | null
  incomeEqualizationPct: number | null
  realizedCapitalGainPct: number | null
  otherIncomePct: number | null
}

export interface EtfDistributionEvent {
  exDividendDate: string
  recordDate: string | null
  paymentDate: string | null
  distributionPerUnit: number | null
  status: string
  composition: EtfDistributionComposition | null
  distributionWarning: string | null
}

// GET /market/etf-distributions?symbol=
export interface EtfDistributions {
  symbol: string
  found: boolean
  trailing12MonthDistributionPerUnit: number | null
  trailing12MonthWindow: { start: string; end: string } | null
  entries: EtfDistributionEvent[]
}

// 最新收盤價與漲跌（GET /stocks/:symbol/daily-price-history 的最後兩個有成交的交易日；報價端點不收 ETF 與特別股）
export interface LatestClose {
  tradeDate: string
  price: number
  change: number | null
  changePercent: number | null
}

export interface EtfPageResponse {
  etf: EtfDetail
  quote: LatestClose | null
  distributions: EtfDistributions | null
  // 2026-10-18 ETF 面向頁：每次配息的填息（同個股的 computeDividendFills）與每月成交。日線讀不到時兩者都是 null
  fills: DividendFillEvent[] | null
  liquidity: EtfLiquidityMonth[] | null
  // 第二批（2026-10-18）：每月快照歷史、每月折溢價、集保股權分散。讀不到是 null
  monthly: EtfMonthlyPoint[] | null
  premium: EtfPremiumMonth[] | null
  holders: ShareholdingDistribution | null
  // 歷年配息率（2026-11-24）：每月一點的近 12 個月配息率，由舊到新、從第一個有值的月開始。讀不到或一個月都算不出來是 null
  yieldHistory: DividendYieldPoint[] | null
}

// GET /etfs/{代號}/monthly-history 的一列（定義同 /etfs/{代號}；2024-01 起）
export interface EtfMonthlyPoint {
  yearMonth: string
  aum: number | null
  holders: number | null
  // 受益權單位數（數據中台 236cd83，2026-11-23）：月報的 units_outstanding，加掛外幣的是整檔合計
  numberOfUnitsIssued?: number | null
  netFlow: number | null
  // 定期定額金額 11-23 當公會獨有藏過、11-24 恢復（SITCA_ONLY_ETF_FIELDS）；戶數同一份月報
  dcaAmount?: number | null
  dcaAccountCount?: number | null
  marketShareRate: number | null
  // 集保戶數（業務中台 00211，2026-12-15）：同一個日曆月，2026-08 起；集保還沒公布那個月、或集保沒有這檔是 null
  custodyAccountCount?: number | null
  nav: number | null
  statutoryAumThreshold: number | null
  belowStatutoryThreshold: boolean | null
}

// 每日折溢價（%）彙總成一個月
export interface EtfPremiumMonth {
  month: string
  tradingDays: number
  average: number
  highest: number
  lowest: number
}

// 集保股權分散：每週併成 5 組（畫圖），最新一週的 15 級原樣（表格）。ETF 與個股共用（個股 /holders，2026-11-12）
export interface ShareholdingDistribution {
  weeks: { dataDate: string; groups: { name: string; holders: number; custodyPct: number }[] }[]
  latestLevels: { level: number; minShares: number | null; maxShares: number | null; holders: number; shares: number; custodyPct: number }[]
}

// 外資及陸資的持股比率（櫃買每天公布，只有上櫃公司有，其他是 null）：months 是每個月最後一天，date、pct 是答句用的那一天，
// change 是那一天比三個月前多幾個百分點（型錄的 foreignHoldingChange3m；剛上櫃不滿三個月是 null）
export interface ForeignHolding { date: string; pct: number; change: number | null; months: { month: string; pct: number }[] }
export interface StockHolders extends ShareholdingDistribution { foreignHolding: ForeignHolding | null }

// 每個月的日均成交（舊到新）。成交金額不受分割影響（0050 2025-06 一拆四之後張數變四倍、金額不變），所以圖畫金額、表兩個都列
export interface EtfLiquidityMonth {
  month: string
  tradingDays: number
  averageDailyValue: number
  averageDailyLots: number
}

// GET /stocks/preferred-stocks 的一列（28 檔）
export interface PreferredStockEntry {
  symbol: string
  // 特別股簡稱（例「富邦特」）
  companyName: string
  isinCode: string | null
  listingDate: string | null
  // sii 上市、otc 上櫃（2026-11-16 起不讀退役的 marketType）
  market: string
  issueDate: string | null
  issuePrice: number | null
  // 每年股息（元）
  dividendRate: number | null
  nominalDividendRatePct: number | null
  currentYieldPct: number | null
  // 最近有成交的收盤與那天（2026-11-16 詞彙檢核 X2 前叫 latestClosePrice／latestPriceDate）
  close: number | null
  tradeDate: string | null
  cumulativeDividend: boolean | null
  participatingExcessDividend: boolean | null
  liquidationPreference: boolean | null
  votingRights: boolean | null
  convertible: boolean | null
  conversionStartDate: string | null
  redeemable: boolean | null
  // 最早可以收回的日子（不是已經收回：上游提醒永遠不要寫「已贖回」）；收回條件是發行條件的原文
  redemptionDate: string | null
  redemptionConditions: string | null
  // 收回殖利率與它假設的收回時點（2026-10-18 特別股專區起用）：
  //   past_redemption_date_assumed_next_period 已過最早可收回日、還沒收回，假設下一期收回
  //   scheduled_redemption_date 最早可收回日還沒到
  //   no_scheduled_redemption_date_assumed_next_period 條款沒有寫收回日，假設下一期
  ytcPct: number | null
  ytcAssumption: string | null
  ytwPct: number | null
  premiumRatePct: number | null
  // 配息年數（數據中台 79ff406＋49dea86，2026-10-31）：完整年度從 max(上市隔年, 2020) 到去年，依除息日的年份、現金 > 0 就算有配。
  // 2020 起是因為 mops 的分派表那年才完整收集。還沒有完整年度的：觀察年數 0、起算年 null、沒配的年份空陣列
  cashDividendObservedYears: number
  cashDividendPaidYears: number
  cashDividendObservedFromYear: number | null
  cashDividendMissedYears: number[]
  // 發行公司的信用評等（數據中台 2f7b6f9，MOPS t191sb01）：每家機構最新公布的一筆，依機構名稱排序；沒有申報是空陣列。是發行公司的，不是這檔特別股的
  issuerCreditRatings: IssuerCreditRating[]
}

// 值都是 MOPS 原文：機構名稱不正規化（中英文、國際與台灣尺度並存）、沒有短期評等是 null 或「無」、展望中英文都有
export interface IssuerCreditRating {
  ratingAgency: string
  longTermRating: string | null
  shortTermRating: string | null
  outlook: string | null
  announcementDate: string
  // 原文出處（業務中台 00166、數據中台 2026-12-03）：那一筆公布年的 MOPS 信評專區清單，那一年所有公司的公布紀錄（專區開不到單一公司）。
  // 數據中台帶值之前是 null，伺服器快取裡的舊列沒有這個鍵
  sourceUrl?: string | null
}

export interface PreferredPageResponse {
  stock: PreferredStockEntry
  quote: LatestClose | null
  // 實際配發的現金股息，依除息日的年份加總（投資人問的是「哪一年領到多少」）；null ＝ 讀不到這一檔的配息紀錄
  dividendsByYear: Record<string, number> | null
}

// ---- REITs 個別頁（2026-10-30，/reit/{代號}；資料是數據中台的 GET /reits/{symbol}、/daily-nav、/distributions，業務中台照轉）----

// GET /reits/{symbol}：基本資料、收益分配政策原文，加上總覽那幾個數字（同 GET /reits 的一列）
export interface ReitDetail {
  symbol: string
  // 簡稱；fundName 是全名
  companyName: string
  fundName: string | null
  trusteeName: string | null
  listingDate: string | null
  maturityDate: string | null
  totalIssueAmountNtd: number | null
  creditRating: string | null
  // 基本資料頁「收益分配」與它的「說明」原文
  distributionPolicy: string | null
  distributionNote: string | null
  close: number | null
  tradeDate: string | null
  nav: number | null
  navDate: string | null
  premiumDiscountPct: number | null
  // 近一年分配與分配率（2026-11-24 起，數據中台 (b′)，使用者選的：以最近一次分配為準、往回 11 個月內的分配合計，次數就是那一年實際配的次數；
  // 原本近 12 個月窗口會一個月擠進三次或一次都沒有）。12 個月內查不到分配時 PerUnit、YieldPct 是 null、Count 是 0
  recentYearDistributionPerUnit: number | null
  recentYearDistributionYieldPct: number | null
  recentYearDistributionCount: number | null
  // 標的不動產（2026-10-30 數據中台 3a8fd18）
  properties: ReitProperty[]
}

// 標的不動產一筆：名稱、地址、類型、樓層、備註是公開資訊觀測站的原文（note 可能是空字串）
export interface ReitProperty {
  name: string | null
  address: string | null
  propertyType: string | null
  floors: string | null
  // 面積換算成坪（沒有面積是 null）；估價一個機構一筆，沒有估價是 []，公告沒寫估價日是 null（01007T 全部都是）（業務中台 055b7f2）
  areaPing: number | null
  appraisals: { appraiser: string; appraisalValueNtd: number; appraisalDate: string | null }[]
  note: string | null
}

// /reits/{symbol}/daily-nav 每日一列，伺服器端併成每月一列（shared/utils/reit-nav.ts）
export type { ReitNavMonthRow as ReitNavMonth, ReitLiquidityMonthRow as ReitLiquidityMonth } from '../utils/reit-nav'

// /reits/{symbol}/distributions 一次分配（由新到舊）。yieldOnPreviousClose＝每單位分配 ÷ 除息前一個交易日的收盤（%，數據中台算好，同個股配息表的同名欄位）；
// distributionPerUnit 是公告原值、小數很長，顯示時自己取位
export interface ReitDistribution {
  exDividendDate: string
  recordDate: string | null
  paymentDate: string | null
  announcementDate: string | null
  distributionPerUnit: number | null
  yieldOnPreviousClose: number | null
}

// GET /reits/{symbol}/distribution-yield-spread 的一個月（2026-11-24）：分配率同快照的口徑（評價日是那個月最後一個有收盤的交易日），10 年期公債
// 殖利率是中央銀行的月資料（晚 1～2 個月公布），利差是兩者相減（百分點）。nullReason：insufficient_history（掛牌未滿 12 個月）、
// no_distribution_records（往前 13 個月查不到分配紀錄）、missing_input（殖利率還沒公布或當月沒有收盤；分配率算得出來時照給，原因指的是利差）
export interface ReitSpreadPoint {
  yearMonth: string
  tradeDate: string | null
  recentYearDistributionYieldPct: number | null
  govBondYield10yPct: number | null
  distributionYieldSpreadPct: number | null
  nullReason: string | null
}

export interface ReitPageResponse {
  reit: ReitDetail
  // 分配率與公債殖利率的利差，每月一點，由舊到新、從第一個算得出分配率的月份開始；讀不到是 null
  spread: ReitSpreadPoint[] | null
  // 摘要卡的收盤價與漲跌（日線最後兩個有成交的交易日，同特別股）；讀不到用 reit.close、沒有漲跌
  quote: LatestClose | null
  // 讀不到是 null，不讓整頁失敗
  navMonths: import('../utils/reit-nav').ReitNavMonthRow[] | null
  distributions: ReitDistribution[] | null
  // 每月成交（含沒成交的日數）與每週集保股權分散（2026-11-23）；讀不到是 null
  liquidity: import('../utils/reit-nav').ReitLiquidityMonthRow[] | null
  holders: ShareholdingDistribution | null
}
