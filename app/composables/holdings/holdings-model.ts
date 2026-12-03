// 持股管理的型別、錯誤代碼與訊息（2026-10-08 從 useHoldings 拆出）：useHoldings（帳本與自訂欄位）、useHoldingsMarket（市場資料）、
// useHoldingsReports（期間報表）三支共用。

// 持股列附的市場資料（業務中台 136e5d6，2026-11-02；GET /holdings 與分享頁的持股列都有，匯入預覽一律 null）。每一欄都可能是 null：
// 三個來源（收盤價、殖利率、每股股利）同時抓，取不到的那一個只有它那幾欄是 null。頁面用 useHoldingsMarket 的 marketOf 換成 HoldingMarket
export interface HoldingMarketFields {
  // 最近一筆有成交的收盤與日期（算市值）
  close?: number | null
  tradeDate?: string | null
  // 最新交易日當天的收盤與日期，那天沒成交是 null；priceChange 是那一天的收盤減交易所參考價（今日漲跌，2026-11-22 起，業務中台 be12cbf）
  dayClose?: number | null
  dayCloseTradeDate?: string | null
  priceChange?: number | null
  // 普通股：近 12 個月的現金股利；特別股：發行條件約定的年股息；ETF：近 12 個月的配息
  dividendPerShare?: number | null
  // 只有 ETF 有
  trailing12MonthWindow?: { start: string, end: string } | null
  // 交易所公布的殖利率（%）與日期；ETF 沒有
  dividendYield?: number | null
  dividendYieldTradeDate?: string | null
}

export interface Holding extends HoldingMarketFields {
  symbol: string
  quantity: number
  // 其中成本不明的股數（業務中台 a742fff）。成本不明的股數先賣。
  costUnknownQuantity: number
  // **只算成本已知的股數**；全部成本不明時是 null
  averageCost: number | null
  totalCost: number
  realizedProfitLoss: number
  // 這批持股領過的現金股利（元，4 位小數；業務中台 1074647，2026-10-23）：除息日計入、股數用除息前一天收盤的持股（ETF 每單位配息），
  // 各帳戶各自算，部位歸零後重新買進從 0 算；沒扣匯費與二代健保補充保費。沒領過是 0，只有匯入預覽是 null
  dividendsReceived?: number | null
  // 證交所／櫃買類股名稱（業務中台 3078dcf，2026-11-02，跟 /holdings/risk 同一份對照）：上游沒分類、類股目錄暫時取不到、匯入預覽時是 null
  sectorName?: string | null
}

export interface Transaction {
  id: string
  // 哪個帳戶（2026-10-19，業務中台 c7d949a）。全部帳戶模式下明細會標出來
  portfolioId: string
  symbol: string
  // REDUCE：依官方減資公告自動算的減資列（業務中台 8224dff，2026-10-23），source "capital-reduction"；quantity 是減資後股數，價格與費稅都是 0
  action: 'BUY' | 'SELL' | 'REDUCE'
  quantity: number
  price: number
  fee: number
  tax: number
  tradeDate: string
  note: string | null
  // 匯入的列才有（業務中台 f3388fd）；手動輸入三個都是 null。期初部位是 source "opening"；
  // 自動入帳的除權配股是 source "stock-dividend"、減資是 "capital-reduction"——都是 業務中台 即時算的虛擬列，id 不是 UUID，不能改也不能刪
  //（PATCH／DELETE 回 400）。
  source: string | null
  externalRef: string | null
  importId: string | null
  // 取得成本不明的買進（業務中台 a742fff）：庫存照算、已實現損益不計入、報酬率當成以市值轉入
  costUnknown: boolean
  // 減資列才有：減資前後股數、退還股款（元，4 位小數；彌補虧損是 0，金額不明的混合式是 null）、每仟股換發股數、
  // 種類（cash_refund／loss_offset／mixed／other，開放的列舉）。note 另有一句中文說明
  capitalReduction?: { heldBefore: number; heldAfter: number; refund: number | null; newSharesPerThousand: number; kind: string } | null
  // source "split-event"：分割與面額變更自動入帳的列（2026-11-07 使用者決定），一樣是 REDUCE 的虛擬列。kind 是開放列舉
  splitEvent?: { heldBefore: number; heldAfter: number; oldShares: number; newShares: number; kind: string } | null
}

export interface TransactionInput {
  symbol: string
  action: 'BUY' | 'SELL'
  quantity: number
  price: number
  fee: number
  tax: number
  tradeDate: string
  note: string | null
  // 只有買進可以是成本不明；成本不明時 price 送 0、不帶費稅（業務中台 規定）
  costUnknown: boolean
  // 記在哪個帳戶（新增時；編輯不能換帳戶）。沒給＝目前選的、唯一的，或先建「我的帳戶」
  portfolioId?: string | null
}

export type SaveResult =
  | { ok: true }
  | { ok: false; reason: 'oversold' | 'unknown' | 'gone' | 'failed'; message: string | null }

export interface ImportShortfall {
  symbol: string
  tradeDate: string
  externalRef: string
  // **那個時點**缺的股數；同一檔有多筆時，後面幾筆是在前一筆已夾成 0 的前提下算的——取最大值，不要相加
  shortBy: number
}

export interface OpeningPosition {
  symbol: string
  quantity: number
  averageCost: number
}

export interface ImportResult {
  // null ＝ 什麼都沒寫（dryRun，或整批都是匯過的重複列）——判斷「有沒有東西可以撤銷」只看這個
  importId: string | null
  insertedCount: number
  duplicateCount: number
  // 跟這個帳戶既有的手動交易對上的列（業務中台 b6a6990，2026-11-24；使用者在業務中台定的規則：同代號、同成交日、同買賣別，兩邊加總的
  // 股數相等、加權均價差 1% 以內）。試算、確認都回；之前匯入過的（duplicateCount）不在裡面。上線前的業務中台沒有這個鍵
  manualMatches?: { symbol: string; tradeDate: string; action: string; manualTransactions: Transaction[]; externalRefs: string[] }[]
  openingPositions: { symbol: string; status: 'created' | 'skipped' }[]
  holdings: Holding[]
  // 證券名單外的代號（ETN、權證、存託憑證…），這些代號的交易都不寫（2026-12-03，使用者選「業務中台略過」，原本整批回 404）。試算、確認都回；
  // 上線前的業務中台沒有這個鍵
  skipped?: string[]
}

// GET /transactions/duplicates 的一組（同上的規則）：手動的與匯入的各自一串，只列候選、不刪。action 是 buy／sell
export interface DuplicateGroup {
  portfolioId: string
  symbol: string
  tradeDate: string
  action: string
  manualTransactions: Transaction[]
  importedTransactions: Transaction[]
}

export type ImportOutcome =
  | { kind: 'ok'; result: ImportResult }
  | { kind: 'shortfalls'; shortfalls: ImportShortfall[] }
  | { kind: 'failed'; message: string }

export interface RealizedResult {
  from: string | null
  to: string | null
  // 只有區間內至少有一筆賣出的代號。excluded* ＝ 賣到成本不明股數、因此不計入損益的部分。
  // costBasis（業務中台 96b55c5，2026-10-21，算報酬率的分母）＝ 賣掉那幾批成本已知股數的先進先出成本（含買進手續費，配股那一批是 0）
  symbols: { symbol: string; realizedProfitLoss: number; costBasis: number; excludedSellCount: number; excludedShares: number }[]
  // 2026-10-07（業務中台 9d691cd）：期間內賣出的統計。sellCount 0 時其他都是 null；金額是元、可為負
  tradeStats: {
    sellCount: number
    winCount: number
    lossCount: number
    winRate: number | null
    averageWin: number | null
    averageLoss: number | null
    profitFactor: number | null
    averageHoldingDays: number | null
  }
  // 各列四捨五入後的加總，所以畫面上的列一定加得起來
  totalRealizedProfitLoss: number
  totalCostBasis: number
  excludedSellCount: number
  excludedShares: number
}

// 持股的配息日程（GET /holdings/dividends，業務中台 97bd1e2，2026-10-17）。預設期間是今天往前 12 個月到往後 3 個月，依除息日排序。
// 股數是除息日前一天收盤的持股（交易日早於除息日的才算，跟配股自動入帳同一條規則）；還沒除息的用今天的持股，sharesHeldIsEstimate。
// 成本不明的股數照算。cashAmount＝股數 × 每股，**還沒扣匯費與二代健保補充保費**，畫面寫「應收」；配股無條件捨去，零股在
// fractionalShares、不算進 cashAmount。持股 0 的事件、只有現金增資認購的「權」不列。
export interface HoldingDividendEvent {
  symbol: string
  exDate: string
  exType: '息' | '權' | '權息'
  // **只代表現金股利的發放日**（analysis-ts 確認）。只配股的「權」一律 null；「權息」的這個日期是現金那一部分
  paymentDate: string | null
  // 配股發放日（業務中台 1070910，2026-10-20）：mops 從 10/20 才收、不回補，之前的配股一律 null（不代表沒發）
  stockDividendDistributionDate?: string | null
  // paid：該發的都發了（權息要現金與配股都發了）；awaiting_payment：已除息、還有沒發的（或發放日未公布）；announced：除息日還沒到；
  // ex_rights_done（業務中台 39b2f06）：只配股、已除權、而且沒有配股發放日（10/20 以前的配股）——不說已入帳也不說未公布。
  // 有配股發放日的照日期判斷成 paid／awaiting_payment。三個欄名是 2026-11-16 詞彙檢核的新名（業務中台 00083，原本 status、cashPerShare、stockRatio）
  payoutStatus: 'paid' | 'awaiting_payment' | 'announced' | 'ex_rights_done'
  // 每股現金股利，金額還沒公布是 null；ETF 是每單位配息
  cashDividend: number | null
  stockDividendRatio: number | null
  sharesHeld: number
  sharesHeldIsEstimate: boolean
  cashAmount: number | null
  stockShares: number | null
  fractionalShares: number | null
}

export interface HoldingDividendsResult {
  from: string
  to: string
  // 判斷 status 用的台北日期
  asOf: string
  dividends: HoldingDividendEvent[]
}

export interface PerformanceResult {
  from: string
  to: string
  // 口徑（業務中台 ae4c135，2026-10-23）："total" ＝持股的現金股利在除息日計入、大盤用加權報酬指數；舊版沒有這個欄位＝都不含息、
  // 價格型加權指數。判斷與名稱在 utils/holdings-summary.ts 的 isTotalReturn／benchmarkName
  returnBasis?: 'total' | 'price'
  // 期間時間加權報酬（小數，6 位）；整段沒有持股時是 null
  twr: number | null
  // 同一段期間的大盤報酬（＝最後一點的 benchmarkCumulative，業務中台 3078dcf）
  benchmarkReturn?: number | null
  // 每個加權指數交易日的累積報酬；第一次有持股之前是 null（不是 0——那會被讀成「那段時間持平」）。
  // benchmarkCumulative 是大盤（加權報酬指數）從同一天起算的累積報酬：基準是持股第一天的前一個指數交易日收盤，持股第一天之前是 null
  series: { tradeDate: string; cumulative: number | null; benchmarkCumulative?: number | null }[]
  // 沒成交、沿用前一個收盤價的天數。刻意不顯示（使用者 2026-10-05：「不用特別寫出來」）——逐檔列出
  // 讀起來像錯誤清單。2026-10-05 量到的大多是上櫃日線停在 9/24 的資料延遲，不是真的沒成交（已回報上游）。
  missingPrices: { symbol: string; dates: number }[]
  // ---- 2026-10-07 加的實際績效指標（業務中台 c4c5b5a／ddb5023；欄位意義見 業務中台 holdings.types.ts 的
  // PortfolioPerformanceReport）。全部是 6 位小數或 null；null 的原因由 utils/holdings-metrics.ts 分開命名。
  // 資金加權報酬，跟 twr 同一個尺度（整段期間）
  mwr: number | null
  // 期間不滿 365 天時兩個都是 null
  annualized: { twr: number | null; mwr: number | null }
  // 金額是元的整數；turnover（0～1）、costPct（%，2026-11-16 起取代 0～1 的 costRatio）是整段期間的值、不年化，沒有曝險時是 null
  trading: { buyAmount: number; sellAmount: number; fees: number; taxes: number; averageMarketValue: number | null; turnover: number | null; costPct: number | null }
  // sampleDays 少於 120 時三個值都是 null
  benchmarkComparison: { sampleDays: number; upCapture: number | null; downCapture: number | null; omega: number | null }
  // 全部年化；sampleDays 少於 120、或 riskFree 是 null 時全部是 null；calmar 期間不滿一年也是 null
  riskAdjusted: {
    sampleDays: number
    sharpe: number | null
    sortino: number | null
    calmar: number | null
    m2: number | null
    beta: number | null
    jensenAlpha: number | null
    trackingError: number | null
    informationRatio: number | null
  }
  // 五大銀行一年期定存；sourceYearMonth ≠ yearMonth 表示那個月還沒有資料、沿用較早的月份
  riskFree: { source: string; latestYearMonth: string | null; rates: { yearMonth: string; ratePct: number; sourceYearMonth: string }[] } | null
  // 2026-10-07（業務中台 9d691cd）：逐年／逐月報酬（頭尾可能不滿一整期，tradingDays 看得出來）
  periodReturns: {
    yearly: { period: number; portfolio: number | null; benchmark: number | null; tradingDays: number }[]
    monthly: { yearMonth: string; portfolio: number | null; benchmark: number | null; tradingDays: number }[]
  }
  // 實際帳本的跌幅：underwaterDays ＝ 期間內低於前高的交易日數，longestUnderwaterDays ＝ 最長連續那一段
  drawdown: { maxDrawdown: number; peakDate: string | null; troughDate: string | null; recoveryDate: string | null; underwaterDays: number; longestUnderwaterDays: number; currentDrawdown: number }
  // 2026-10-16（業務中台 5afaf57）：同樣的現金流（算 mwr 的那一串）改在同樣的日子買賣加權指數。指數不扣交易成本、兩邊都不含現金股利。
  // 整個是 null：期間內沒有曝險，或第一筆現金流之前加權指數沒有收盤。endValue 可以是負的（影子組合賣超），那時 mwr 一律 null，
  // difference（portfolioEndValue − endValue，元）照算。舊版 image 沒有這個欄位，讀的時候當 null
  sameFlowsBenchmark?: { endValue: number; portfolioEndValue: number; difference: number; mwr: number | null } | null
}

// error：讀取失敗（交給全站彈窗，2026-10-11）；沒有 error 的失敗是可行動的 4xx（例如開始日期早於個股歷史價格），留在頁面上提示
export type PerformanceOutcome = { ok: true; result: PerformanceResult } | { ok: false; message: string; error?: unknown }

// 自訂欄位（GET/PUT /users/me/holding-columns，整份取代；規格 2026-10-05 已送 業務中台）。公式只存不算，
// 計算在 app/utils/holdings-formula.ts。
export interface HoldingColumn {
  id: string
  label: string
  formula: string
  format: 'number' | 'percent' | 'money'
  decimals: number
}

export type SaveColumnsResult = { ok: true } | { ok: false; reason: 'quota' | 'failed'; message: string | null }

export interface RiskDrawdown {
  // ≤ 0 的小數；期間內沒跌過是 0；沒有持股或總市值 ≤ 0（算不出來）時是 null
  depth: number | null
  peakDate: string | null
  troughDate: string | null
  // 回到前高的那一天；期間結束時還沒回到是 null
  recoveryDate: string | null
}

// 2026-10-07 加的分佈型風險：下行標準差（年化、門檻 0）、潰瘍指數、單日 95% VaR／ES（報酬，通常 ≤ 0）。
// 樣本少於 100 個交易日時 VaR／ES 是 null。
export interface RiskDistribution {
  downsideDeviation: number | null
  ulcerIndex: number | null
  valueAtRisk95: number | null
  expectedShortfall95: number | null
}

export interface RiskReport {
  from: string
  to: string
  tradingDays: number
  weightsAsOf: string | null
  // 現在持股的總市值（元，整數）；VaR／ES 的金額就是拿它乘的
  marketValue: number | null
  portfolio: { annualizedVolatility: number | null; beta: number | null; correlation: number | null; maxDrawdown: RiskDrawdown | null; valueAtRisk95Amount: number | null; expectedShortfall95Amount: number | null } & RiskDistribution
  benchmark: { annualizedVolatility: number | null; maxDrawdown: RiskDrawdown | null } & RiskDistribution
  // 只看現在的市值權重，所以除非沒有持股都有值。effectiveHoldingCount（2026-11-16 前叫 effectiveHoldings）＝ 1 ÷ HHI
  concentration: { hhi: number; effectiveHoldingCount: number; topThreeWeight: number } | null
  // Σ wᵢσᵢ ÷ σₚ（≥ 1）；樣本少於 120 個交易日是 null
  diversificationRatio: number | null
  // partial ＝ 期間中才有股價（例如中途上市），firstPriceDate 之前沒有參與。riskContribution 是佔組合變異數的
  // 比例（加總約 1）；樣本少於 120 天、或這一檔沒參與時是 null
  holdings: { symbol: string; weight: number | null; priceHistoryAvailability: 'full' | 'partial' | 'none'; firstPriceDate: string | null; riskContribution: number | null }[]
  // 2026-10-07（業務中台 9d691cd）。上游失敗時整個是 null。effectiveSectorCount（2026-11-16 前叫 effectiveSectors）＝ 1 ÷ 產業 HHI
  sectors: { effectiveSectorCount: number; groups: { sectorCode: string | null; sectorName: string | null; weight: number; symbols: string[] }[] } | null
  // 組合本益比／股價淨值比是調和平均；*Coverage ＝ 有這個數字的持股佔市值的比例（虧損公司與 ETF 沒有本益比）。portfolioCashDividendYield 是 %（2026-11-16 起取代 0～1 的 dividendYield）。網站目前沒讀 concentration、sectors、fundamentals
  fundamentals: { dividendIncome: number | null; portfolioCashDividendYield: number | null; dividendCoverage: number | null; peRatio: number | null; peCoverage: number | null; pbRatio: number | null; pbCoverage: number | null } | null
}



// error：讀取失敗（交給全站彈窗，2026-10-11）；沒有 error 的失敗是可行動的 4xx（例如開始日期早於個股歷史價格），留在頁面上提示
export type RiskOutcome = { ok: true; result: RiskReport } | { ok: false; message: string; error?: unknown }

export interface HoldingMarket {
  price: number | null
  priceDate: string | null
  // 今日漲跌用（2026-10-15）：最近一個交易日的收盤（那天沒成交是 null）與那一天的收盤減參考價（priceChange，2026-11-22 起；原本是前一日收盤）。
  // 跟上面的 price（最近一筆有成交的收盤，算市值用）不同：市值要有價格就好，今日漲跌要的是「那一天」的變動
  dayPrice: number | null
  dayPriceDate: string | null
  priceChange: number | null
  dividendPerShare: number | null
  // 交易所公布的殖利率（%，screener 的 dividendYield.EOD）；ETF 沒有這個欄位
  dividendYield: number | null
  yieldDate: string | null
}

// 賣超的判斷看 `error.code === "LEDGER_OVERSOLD"`（業務中台 說那是唯一穩定的部分）。數字目前只在英文訊息裡：
// `Selling 500 shares of "2330" on 2026-10-05 would exceed the 300 you hold at that point`
// 抽出日期與當時股數換成中文；措辭變了就退回不帶數字的說法，不顯示英文。
export const LEDGER_OVERSOLD = 'ledger_oversold'
// 一律依 業務中台 的錯誤代碼判斷，不看狀態碼、不解析訊息文字（使用者 2026-10-08：「依錯誤代碼判斷」）。
// 匯入或撤銷匯入會讓之後的賣出超過持有股數（業務中台 e1acb32）
export const LEDGER_SHORTFALL = 'ledger_shortfall'
// 期間早於股價歷史；最早可選的日期在 earliestPriceDate（業務中台 aa12b78）。原本是用正規表達式從英文訊息裡抓日期
const RANGE_BEFORE_PRICE_HISTORY = 'range_before_price_history'

export function earliestPriceDateOf(error: unknown): string | null {
  if (businessErrorCode(error) !== RANGE_BEFORE_PRICE_HISTORY) return null
  const date = (error as { data?: { earliestPriceDate?: unknown } }).data?.earliestPriceDate
  return typeof date === 'string' ? date : null
}

const OVERSOLD_PATTERN = /on (\d{4}-\d{2}-\d{2}) would exceed the (\d+) you hold/

export function oversoldMessage(raw: string | null): string {
  const match = raw ? OVERSOLD_PATTERN.exec(raw) : null
  if (!match) return '這筆賣出會超過當時持有的股數。'
  return `這筆賣出會超過當時持有的股數：${match[1]} 當時持有 ${groupThousands(match[2]!)} 股。`
}
