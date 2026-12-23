import type { EtfDetail, EtfDistributions, EtfMonthlyPoint, EtfPremiumMonth, ForeignHolding, LatestClose, PreferredStockEntry, ShareholdingDistribution } from '#shared/types/screener-detail'
import type { DividendYieldPoint } from '#shared/types/stock-dividend-yield-history'

// 篩選區兩種個別頁（ETF、特別股）與它們的 sitemap 的伺服器端讀取（2026-10-15 三組篩選重新設計）。同 stock-data.ts 的規則：
// businessFetch 丟錯就不快取、具名、stale-while-revalidate。

export const cachedEtf = defineCachedFunction(
  (symbol: string) => businessFetch<EtfDetail>(`/etfs/${symbol}`),
  // 規模、受益人數是月報，淨值與折溢價每天變；6 小時夠新
  { name: 'etf-detail', getKey: symbol => symbol, ...swrCache(6 * HOUR, TTL_STATIC) }
)

export const cachedEtfDistributions = defineCachedFunction(
  (symbol: string) => businessFetch<EtfDistributions>('/market/etf-distributions', { query: { symbol } }),
  { name: 'etf-distributions', getKey: symbol => symbol, ...swrCache(6 * HOUR, TTL_STATIC) }
)

// ETF 第二批面向（2026-10-18，業務中台 f667085 轉發 analysis-ts 6189b3d）。每月快照歷史（2024-01 起）原樣
export const cachedEtfMonthlyHistory = defineCachedFunction(
  async (symbol: string): Promise<EtfMonthlyPoint[]> => (await businessFetch<{ entries: EtfMonthlyPoint[] }>(`/etfs/${symbol}/monthly-history`)).entries ?? [],
  { name: 'etf-monthly-history', getKey: symbol => symbol, ...swrCache(6 * HOUR, TTL_STATIC) }
)

// ETF 歷年配息率（2026-11-24，使用者「etf 個別瀏覽要加上 歷年 殖利率」；數據中台 a917c22、業務中台轉發）：每月最後一個有成交的交易日
// 一點，形狀同個股的殖利率歷史。配息 2005-05 起（2019 以前是公開資訊觀測站，2026-11-25），讀近 10 年；開頭整段 null（insufficient_history）
// 拿掉，圖與答句從第一個有值的月開始，同個股
export const cachedEtfDistributionYieldHistory = defineCachedFunction(
  async (symbol: string): Promise<DividendYieldPoint[]> => {
    const { entries } = await businessFetch<{ entries: DividendYieldPoint[] | null }>(`/etfs/${symbol}/distribution-yield-history`, { query: { lookbackYears: 10 } })
    const first = (entries ?? []).findIndex(entry => entry.value !== null)
    return first < 0 ? [] : entries!.slice(first)
  },
  // 最新一點每天變一次，同個股那支
  { name: 'etf-distribution-yield-history', getKey: symbol => symbol, ...swrCache(HOUR, TTL_STATIC) }
)

// 每日折溢價彙總成每月的平均、最高、最低：0050 全歷史 5,410 天約 428KB，快取與頁面都只放彙總（約 270 個月）。沒成交的日子上游 null，不算。
// 淨值與收盤價沒有還原分割，但折溢價是同一天的市價對淨值，不受分割影響
export const cachedEtfPremiumMonths = defineCachedFunction(
  async (symbol: string): Promise<EtfPremiumMonth[]> => {
    const { entries } = await businessFetch<{ entries: { tradeDate: string; premiumDiscountPct: number | null }[] }>(`/etfs/${symbol}/daily-nav`)
    const traded = (entries ?? []).flatMap(day => (day.premiumDiscountPct === null ? [] : [{ month: day.tradeDate.slice(0, 7), pct: day.premiumDiscountPct }]))
    return [...Map.groupBy(traded, day => day.month)].map(([month, days]) => {
      const values = days.map(day => day.pct)
      return {
        month,
        tradingDays: values.length,
        average: Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100,
        highest: Math.max(...values),
        lowest: Math.min(...values)
      }
    })
  },
  { name: 'etf-premium-months', getKey: symbol => symbol, ...swrCache(6 * HOUR, TTL_STATIC) }
)

// 個股持有人結構頁的外資那一段：每月最後一天的持股比率 132 期（數據中台 sampling=monthEnd，2026-12-23），加上型錄算好的三個月變化。
// 變化是某一天算的，答句的比率要取同一天，那天多半不是月底，所以另外讀最近 10 天
export const cachedForeignHolding = defineCachedFunction(
  async (symbol: string): Promise<ForeignHolding | null> => {
    const field = 'foreignHoldingChange3m.EOD'
    const read = (query: { limit: number; sampling?: 'monthEnd' }) => businessFetch<{ entries: { tradeDate: string; sharesHeldPct: number | null }[] }>(`/stocks/${symbol}/foreign-shareholding-history`, { query })
    const [monthly, recent, values] = await Promise.all([
      read({ sampling: 'monthEnd', limit: 132 }),
      read({ limit: 10 }),
      businessFetch<{ results: { values: Record<string, { value: number | null; knowledgeDate: string | null } | undefined> }[] }>('/screener/values', { method: 'POST', body: { symbols: [symbol], columns: [{ field }] } })
    ])
    return foreignHoldingOf([...monthly.entries, ...recent.entries], values.results[0]?.values[field])
  },
  { name: 'stock-foreign-holding', getKey: symbol => symbol, ...swrCache(HOUR, TTL_DAILY) }
)

// 集保股權分散（每週，2026-09-18 起）：15 個級距併成 5 組畫圖（用每級的股數上限分，不寫死級數），最新一週的 15 級原樣給表格。
// 第 16 級（調整）與第 17 級（合計）不畫。個股（/stock/{code}/holders）也走 /etfs 這條：上游用代號查、不限 ETF（數據中台與業務中台
// 2026-11-12 確認，不另開股票路徑）。查無的 404 detail 寫著 ETF，所以不顯示上游原文
const HOLDER_GROUPS = [
  { name: '不到 1 張', upTo: 999 },
  { name: '1～10 張', upTo: 10_000 },
  { name: '10～100 張', upTo: 100_000 },
  { name: '100～1,000 張', upTo: 1_000_000 },
  { name: '1,000 張以上', upTo: Infinity }
]
export const cachedShareholdingDistribution = defineCachedFunction(
  async (symbol: string): Promise<ShareholdingDistribution> => {
    type Level = ShareholdingDistribution['latestLevels'][number] & { levelKind: string }
    const { entries } = await businessFetch<{ entries: { dataDate: string; levels: Level[] }[] }>(`/etfs/${symbol}/shareholding-distribution`)
    const weeks = (entries ?? []).map(({ dataDate, levels }) => {
      const brackets = levels.filter(level => level.levelKind === 'bracket')
      return {
        dataDate,
        groups: HOLDER_GROUPS.map((group, index) => {
          const members = brackets.filter(level => (level.maxShares ?? Infinity) <= group.upTo && (index === 0 || (level.maxShares ?? Infinity) > HOLDER_GROUPS[index - 1]!.upTo))
          return { name: group.name, holders: members.reduce((sum, level) => sum + level.holders, 0), custodyPct: Math.round(members.reduce((sum, level) => sum + level.custodyPct, 0) * 100) / 100 }
        })
      }
    })
    const latest = entries?.at(-1)?.levels.filter(level => level.levelKind === 'bracket') ?? []
    return { weeks, latestLevels: latest.map(({ level, minShares, maxShares, holders, shares, custodyPct }) => ({ level, minShares, maxShares, holders, shares, custodyPct })) }
  },
  { name: 'shareholding-distribution', getKey: symbol => symbol, ...swrCache(6 * HOUR, TTL_STATIC) }
)

// 28 檔一次讀完；個別頁與 sitemap 共用
export const cachedPreferredStocks = defineCachedFunction(
  async () => (await businessFetch<{ entries: PreferredStockEntry[] }>('/stocks/preferred-stocks')).entries,
  // -v2（2026-11-16）：收盤價改叫 close／tradeDate（X2），舊名的那份存著的列沒有新名
  { name: 'preferred-stocks-v2', getKey: () => 'all', ...swrCache(HOUR, TTL_STATIC) }
)

// 只要最後兩個有成交的交易日（摘要卡的股價與漲跌）；拿 5 天是為了跳過收盤價 0 的無成交日（isRealClose）
export const cachedLatestClose = defineCachedFunction(
  async (symbol: string): Promise<LatestClose | null> => {
    const response = await businessFetch<{ entries: { tradeDate: string; close: number }[] }>(`/stocks/${symbol}/daily-price-history`, { query: { limit: 5 } })
    const closes = [...(response.entries ?? [])].filter(isRealClose).sort((a, b) => a.tradeDate.localeCompare(b.tradeDate))
    const last = closes.at(-1)
    if (!last) return null
    const previous = closes.at(-2)
    const change = previous ? Number((last.close - previous.close).toFixed(4)) : null
    return {
      tradeDate: last.tradeDate,
      price: last.close,
      change,
      changePercent: previous && change !== null ? Number(((change / previous.close) * 100).toFixed(2)) : null
    }
  },
  { name: 'latest-close', getKey: symbol => symbol, ...swrCache(HOUR, TTL_STATIC) }
)

// sitemap 用的 ETF 代號清單：POST /etf-screener 一頁最多 200 筆（2026-10-15 共 339 檔，兩頁）
const ETF_PAGE_SIZE = 200

export const cachedEtfSymbols = defineCachedFunction(
  async (): Promise<string[]> => {
    const symbols: string[] = []
    for (let page = 1; ; page += 1) {
      const response = await businessFetch<{ totalPages: number; results: { symbol: string }[] }>('/etf-screener', {
        method: 'POST',
        body: { columns: [{ field: 'market' }], page, pageSize: ETF_PAGE_SIZE }
      })
      symbols.push(...response.results.map(row => row.symbol))
      if (page >= response.totalPages) return symbols
    }
  },
  { name: 'etf-symbols', getKey: () => 'all', ...swrCache(TTL_STATIC, TTL_STATIC) }
)
