import type { BusinessCycleIndicatorPoint, BusinessCycleSensitivity, BusinessCyclePeriod, BusinessCycleReferenceCycle, DirectoryCompany, DirectorySector, ExDividendKind, ExDividendMonthCell, ExDividendRow, MarketDirectory, RankingPageData, RankingRow, ScreenerSector, ScreenerTemplateSummary, SectorCompanies, SectorCompanyRow, SectorCycleRow, SectorCycleSummary, SectorGrowthSummary, SectorMetricHistory, SectorMonthlyRevenue, SectorStat, SectorStats, SectorDividendSummaryPageData } from '#shared/types/hub'

// Market-wide datasets behind the hub pages（/stock 個股總表, /industry/…, /rank/…, /screener/…）— 2026-09-19, the SEO build. 總經特區的資料在 macro-data.ts（2026-10-08 拆出）。 Same defineCachedFunction rules as stock-data.ts:
// businessFetch throws → nothing cached; explicit names; stale-while-revalidate. These are the
// single source for BOTH the /api/hub/* routes and the sitemap handler, so a page and the
// sitemap can never disagree about which sectors/rank pages exist.

export const TTL_DAILY = 6 * HOUR
export const TTL_STATIC = 24 * HOUR
const TTL_CATALOG = 1 * HOUR

// GET /industries/securities-sectors → the 36 exchange sectors this app has a slug for.
//
// CROSS-CHECKED AGAINST THE DIRECTORY（2026-09-23）, not taken from the catalog alone. The catalog's
// own `companyCount` disagrees with it: 業務中台 reports 32 companies under 13 電子工業（舊分類）,
// while getMarketDirectory has no sector 13 at all（34 sectors against the catalog's 35）. That
// disagreement reached a reader as a BROKEN LINK — the homepage rendered a chip reading
//「電子工業（舊分類）（32）」whose page answers 404, because industry/[code].get.ts 404s a sector
// with neither screener rows nor directory members. Measured: 35 chips on the homepage, 34 resolving.
//
// A dead link on the page whose whole job is looking trustworthy is not a cosmetic bug: the
// credibility reference this app follows lists「零 404 斷鏈」among the things a site must not have.
// So the count is no longer trusted on its own — a sector ships only if somebody is actually
// listed under it.
export const getSectors = defineCachedFunction(
  async (): Promise<ScreenerSector[]> => {
    const [response, directory] = await Promise.all([
      businessFetch<{ sectors: { sectorCode: string; sectorName: string; companyCount: number; subSectors?: { subSectorCode: string; subSectorName: string; companyCount: number }[] }[] }>('/industries/securities-sectors'),
      getMarketDirectory()
    ])
    // 家數用 directory 自己數、而且**排除興櫃**，不用型錄的 companyCount（2026-10-01）。
    //
    // 原本直接用型錄那個數字，而 2026-09-26「industry 請先不要顯示興櫃的公司」之後，產業頁的公司表
    // 已經不含興櫃——於是膠囊寫的家數跟點進去看到的家數對不上。實測 34 個類股裡 26 個不一致，最大的
    // 是生技醫療業：膠囊 252、頁面實際列出 159（差 93 全部是興櫃）。
    //
    // 兩個數字都「對」，但一個頁面上只能有一種意思，而讀者會拿膠囊的數字去對表格的列數。
    // 選列出的那個：顯示的數字必須是讀者數得出來的那個。
    //
    // 這同時取代了舊的 `listed.has(code)` 交叉檢查——家數 > 0 本身就蘊含「directory 裡有成員」，
    // 而且門檻更嚴（只有興櫃成員的類股也會被擋掉，那種類股的頁面會列出 0 家）。
    const listedCounts = new Map(
      directory.sectors.map(sector => [sector.code, sector.companies.filter(company => !company.isEmerging).length])
    )
    // 篩選查得到興櫃，類股條件的選項寫含興櫃的家數（2026-12-23：金融保險業寫 40、查出來 45）
    const screenerCounts = new Map(directory.sectors.map(sector => [sector.code, sector.companyCount]))
    const sectors: ScreenerSector[] = []
    for (const sector of response.sectors) {
      const known = SECTORS[sector.sectorCode]
      const companyCount = listedCounts.get(sector.sectorCode) ?? 0
      if (!known || companyCount <= 0) continue
      sectors.push({ code: sector.sectorCode, name: known.name, slug: known.slug, companyCount, screenerCount: screenerCounts.get(sector.sectorCode) ?? companyCount, subSectors: (sector.subSectors ?? []).map(sub => ({ code: sub.subSectorCode, name: sub.subSectorName, screenerCount: sub.companyCount })) })
    }
    return sectors.sort((a, b) => a.code.localeCompare(b.code))
  },
  { name: 'hub-sectors-v3', ...swrCache(TTL_STATIC, TTL_STATIC) }
)

interface StocksCollectionResponse {
  count: number
  // market 是 TYPEK：sii 上市、otc 上櫃、rotc 興櫃
  entries: { symbol: string; companyName: string | null; market: string | null; sectorCode?: string | null; sectorName?: string | null }[]
}

const LISTED_SYMBOL = /^\d{4}$/
const STOCKS_PAGE_LIMIT = 1000

// GET /stocks（with market/sectorCode/sectorName since 業務中台 652eb68, 2026-09-19）paged in
// 1,000s → every four-digit symbol grouped by sector. The ~51 symbols 業務中台 files under a
// non-industry code（07/91/98/XX → sectorCode null）are left out.
export const getMarketDirectory = defineCachedFunction(
  async (): Promise<MarketDirectory> => {
    const bySector = new Map<string, DirectoryCompany[]>()
    let offset = 0
    let total = Infinity
    while (offset < total) {
      const response = await businessFetch<StocksCollectionResponse>('/stocks', { query: { limit: STOCKS_PAGE_LIMIT, offset } })
      total = response.count
      if (!response.entries.length) break
      for (const entry of response.entries) {
        if (!LISTED_SYMBOL.test(entry.symbol)) continue
        // isEmerging 帶上來但**不在這裡過濾**（2026-09-26「industry 請先不要顯示興櫃的公司」）：這份
        // directory 不只餵 /industry，在源頭砍掉會連帶改到沒被指名的頁面。哪一頁要不要顯示興櫃是那一頁
        // 自己的決定，資料在這裡備好就好。興櫃股的代號同樣是四碼（6744、6748…），所以 LISTED_SYMBOL
        // 那道正規表示式擋不掉它們——這個欄位是唯一可靠的判準。
        // name 可能是 null（業務中台 f750e92）：用代號頂上，產業頁表格與搜尋都假設它是字串
        const company: DirectoryCompany = { symbol: entry.symbol, name: entry.companyName ?? entry.symbol, isEmerging: entry.market === 'rotc' }
        const code = entry.sectorCode ?? null
        if (code && SECTORS[code]) {
          const list = bySector.get(code) ?? []
          list.push(company)
          bySector.set(code, list)
        }
      }
      offset += response.entries.length
    }
    const bySymbol = (a: DirectoryCompany, b: DirectoryCompany) => a.symbol.localeCompare(b.symbol)
    const sectors: DirectorySector[] = [...bySector.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, companies]) => ({ code, name: SECTORS[code]!.name, slug: SECTORS[code]!.slug, companyCount: companies.length, companies: companies.sort(bySymbol) }))
    return { sectors }
  },
  { name: 'hub-market-directory', ...swrCache(TTL_DAILY, TTL_STATIC) }
)

interface ScreenerFieldValue {
  value: string | number | null
  knowledgeDate: string
  nullReason: string | null
  fiscalYear?: number | null
}

interface ScreenerRunResponse {
  count: number
  page: number
  pageSize: number
  totalPages: number
  columns: { field: string; metricName: string; fieldName: string; unit: string | null }[]
  results: ScreenerResultRow[]
}

interface ScreenerResultRow { symbol: string; companyName: string | null; values: Record<string, ScreenerFieldValue | null> }
const companyNameOf = (row: ScreenerResultRow) => row.companyName ?? row.symbol

// The screener's own "sector population": a {min:null,max:null} filter keeps only rows where
// that field exists, and debtRatio.Q is the widest one（2,066 rows market-wide on 2026-09-19 vs
// 1,400–1,800 for the others）. Any page that includes stock.price is capped at 100 rows by 業務中台,
// so this pages in 100s.
const SECTOR_POPULATION_FIELD = 'debtRatio.Q'
// 殖利率讀自算的近 12 個月現金股利殖利率（2026-10-24，使用者「現在就換」，同篩選與排行，理由見 app/utils/replaced-metrics.ts）；
// 股價淨值比讀即時版（2026-11-01，同上）；股利成長讀持股股利 5 年成長率（2026-11-04，理由見 SectorCompanyRow）
const SECTOR_COLUMNS = ['stock.price', 'exchangePeRatio.EOD', 'livePbRatio.EOD', 'liveCashDividendYield.EOD', 'roe.TTM', 'debtRatio.Q', 'holdingDividendGrowthRate.5Y_EOD', 'revenueGrowthRate.TTM', 'netIncomeGrowthRate.TTM', 'dividendPayoutRatio.FY']
const SECTOR_PAGE_SIZE = 100
const SECTOR_MAX_PAGES = 30

// 照 2026-10-25 當時 analysis-ts 的算法（它的 statistics.ts：percentile＋round2）：下界加上權重乘差距，再四捨五入到兩位。原本是兩數加權相加後 toFixed(2)，
// 兩數平均剛好落在 .005 時浮點誤差偏向另一邊，類股頁跟總覽頁差 0.01（2026-10-25 量到 4 個類股，例如紡織 2.60 對 2.61；換寫法後 34/34 一致）
function quantile(sorted: number[], q: number): number | null {
  if (!sorted.length) return null
  const position = (sorted.length - 1) * q
  const lower = Math.floor(position)
  const value = sorted[lower]! + (position - lower) * (sorted[Math.min(lower + 1, sorted.length - 1)]! - sorted[lower]!)
  return Math.round(value * 100) / 100
}

function sectorStat(values: (number | null)[]): SectorStat {
  const sorted = values.filter((value): value is number => value !== null).sort((a, b) => a - b)
  return { count: sorted.length, median: quantile(sorted, 0.5), q1: quantile(sorted, 0.25), q3: quantile(sorted, 0.75), p10: quantile(sorted, 0.1), p90: quantile(sorted, 0.9) }
}

function sectorStats(rows: SectorCompanyRow[]): SectorStats {
  // 殖利率算每一家算過殖利率的公司，停止買賣、很久沒成交的照最後一次成交算（2026-12-10，使用者：「其他指標比如本益比 可以用前一天有數字的去計算」，
  // 原本只算 14 天內有成交的）。上游 sector-dividend-summary 同一天拿掉 14 天的條件，總覽頁與類股頁才是同一個數字。沒有日期的是從沒算過殖利率的公司
  const currentYields = rows.filter(row => row.dividendYieldDate !== null)
  return {
    peRatio: sectorStat(rows.map(row => row.peRatio)),
    pbRatio: sectorStat(rows.map(row => row.pbRatio)),
    // 近 12 個月沒有配息紀錄的公司自算是空值（分不出不配息還是還沒公告），類股的分布把它們算成 0%：沒配息的公司是類股樣貌的一部分，
    // 排除的話配息公司少的類股會被灌高（觀光 1.83% → 4.57%）。指數與類股殖利率的慣例同樣算 0（2026-10-24，使用者選「沒配息算 0%」）
    dividendYield: sectorStat(currentYields.map(row => row.dividendYield ?? 0)),
    roe: sectorStat(rows.map(row => row.roe))
  }
}

export const getSectorCompanies = defineCachedFunction(
  async (code: string): Promise<SectorCompanies> => {
    const rows: SectorCompanyRow[] = []
    const quoteDates: (string | undefined)[] = []
    const fundamentalsDates: (string | undefined)[] = []
    let page = 1
    let totalPages = 1
    while (page <= totalPages && page <= SECTOR_MAX_PAGES) {
      const response = await businessFetch<ScreenerRunResponse>('/screener', {
        method: 'POST',
        body: {
          filters: [{ field: SECTOR_POPULATION_FIELD, min: null, max: null, exclude: false }],
          sectorCodes: [code],
          columns: SECTOR_COLUMNS,
          sortField: 'symbol',
          order: 'asc',
          page,
          pageSize: SECTOR_PAGE_SIZE
        }
      })
      totalPages = response.totalPages
      for (const result of response.results) {
        const cell = (field: string) => result.values[field] ?? null
        const number = (field: string) => numericValue(cell(field)?.value)
        quoteDates.push(cell('stock.price')?.knowledgeDate, cell('exchangePeRatio.EOD')?.knowledgeDate, cell('liveCashDividendYield.EOD')?.knowledgeDate)
        fundamentalsDates.push(cell('roe.TTM')?.knowledgeDate, cell('debtRatio.Q')?.knowledgeDate)
        rows.push({
          symbol: result.symbol,
          name: companyNameOf(result),
          price: number('stock.price'),
          peRatio: number('exchangePeRatio.EOD'),
          pbRatio: number('livePbRatio.EOD'),
          dividendYield: number('liveCashDividendYield.EOD'),
          dividendYieldDate: cell('liveCashDividendYield.EOD')?.knowledgeDate || null,
          roe: number('roe.TTM'),
          debtRatio: number('debtRatio.Q'),
          holdingDividendGrowthRate5y: number('holdingDividendGrowthRate.5Y_EOD'),
          revenueGrowthRate: number('revenueGrowthRate.TTM'),
          netIncomeGrowthRate: number('netIncomeGrowthRate.TTM'),
          dividendPayoutRatio: number('dividendPayoutRatio.FY'),
          dividendPayoutRatioYear: cell('dividendPayoutRatio.FY')?.fiscalYear ?? null,
          dividendPayoutRatioLoss: cell('dividendPayoutRatio.FY')?.nullReason === 'zero_or_negative_denominator'
        })
      }
      if (!response.results.length) break
      page += 1
    }
    rows.sort((a, b) => a.symbol.localeCompare(b.symbol))
    return {
      code,
      rows,
      stats: sectorStats(rows),
      quoteDate: maxIsoDate(quoteDates),
      fundamentalsDate: maxIsoDate(fundamentalsDates)
    }
  },
  // -v2：2026-11-01 股價淨值比換成即時版，舊鍵裡是交易所的數字；-v3：2026-11-04 股利成長換成持股股利成長率，舊鍵裡沒有那幾欄；-v4：2026-11-10 多了盈餘發放率
  { name: 'hub-sector-companies-v4', getKey: code => code, ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// 一個類股的上市櫃公司（2026-10-09 從 /api/hub/industry/:code 抽出來，產業成長座標圖共用）。興櫃不顯示（2026-09-26
// 「industry 請先不要顯示興櫃的公司」）；興櫃代號同樣四碼，screener 列上也沒有市場別，只能 join 目錄的 isEmerging。
// **統計在過濾之後重算**：原本 stats 是 getSectorCompanies 在過濾前算的，類股頁的四分位數字因此含興櫃、表格卻不含。
export async function getListedSectorCompanies(code: string) {
  const [companies, directory] = await Promise.all([getSectorCompanies(code), getMarketDirectory()])
  const allMembers = directory.sectors.find(sector => sector.code === code)?.companies ?? []
  const emerging = new Set(allMembers.filter(company => company.isEmerging).map(company => company.symbol))
  const rows = companies.rows.filter(row => !emerging.has(row.symbol))
  return {
    companies: { ...companies, rows, stats: sectorStats(rows) },
    members: allMembers.filter(company => !company.isEmerging)
  }
}

// /industries/sensitivity：各類股的景氣敏感度（2026-10-24）。上游在國發會每月公布新數字後自己重算、排好名次，這裡原樣轉
export const getBusinessCycleSensitivity = defineCachedFunction(
  () => businessFetch<BusinessCycleSensitivity>('/industries/business-cycle-sensitivity'),
  { name: 'hub-business-cycle-sensitivity', ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// /industries/growth：各類股的營收、淨利近四季年增率中位數（2026-10-10 起讀上游 GET /industries/sector-summary，取代原本
// 34 次 getSectorCompanies；上游同樣是每家各自最新一筆的混期快照、排除興櫃）。沒有 p10／p90，那兩格是 null。
const GROWTH_FIELDS = ['revenueGrowthRate.TTM', 'netIncomeGrowthRate.TTM'] as const
interface SectorSummaryResponse {
  sectors: { sectorCode: string; sectorName: string; companyCount: number; fields: Record<string, { count: number; median: number | null; q1: number | null; q3: number | null }> }[]
}
export const getSectorGrowthSummary = defineCachedFunction(
  async (): Promise<SectorGrowthSummary> => {
    const [summary, sectors] = await Promise.all([
      businessFetch<SectorSummaryResponse>('/industries/sector-summary', { query: { fields: GROWTH_FIELDS.join(',') } }),
      getSectors()
    ])
    const slugOf = new Map(sectors.map(sector => [sector.code, sector.slug]))
    const stat = (cell: SectorSummaryResponse['sectors'][number]['fields'][string] | undefined): SectorStat =>
      ({ count: cell?.count ?? 0, median: cell?.median ?? null, q1: cell?.q1 ?? null, q3: cell?.q3 ?? null, p10: null, p90: null })
    return {
      sectors: summary.sectors
        .filter(row => slugOf.has(row.sectorCode))
        .map(row => ({
          code: row.sectorCode,
          name: row.sectorName,
          slug: slugOf.get(row.sectorCode)!,
          revenueGrowthRate: stat(row.fields[GROWTH_FIELDS[0]]),
          netIncomeGrowthRate: stat(row.fields[GROWTH_FIELDS[1]])
        }))
    }
  },
  { name: 'hub-sector-growth-summary', ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// 類股指標中位數逐期（產業頁三率走勢，近四季 20 期）。只收季報型指標，每股類上游回 400。個股指標頁的「跟同類股中位數比」
// 2026-10-14 拿掉（指標頁一致性盤點，只有 5 頁有）。
export const getSectorMetricHistory = defineCachedFunction(
  (code: string, metricCode: string): Promise<SectorMetricHistory> =>
    businessFetch<SectorMetricHistory>(`/industries/${code}/metric-history`, { query: { metricCode, timeframe: 'TTM', limit: 20 } }),
  { name: 'hub-sector-metric-history', getKey: (code, metricCode) => `${code}:${metricCode}:TTM:20`, ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// 類股月營收（冷查詢 1～2 秒，上游建議快取）。抓到上游上限 132 個月（2026-10-10 業務中台與 analysis-ts 758a2b90 一起從
// 120 調上來）：使用者要的回補目標是 2016-01（國發會第 15 次循環起點 2016-02 之前），約 128 個月。回補到之前上游只有
// 60 個月（2021-09 起），多要的部分回空，hasMore:false。/industries/cycle 與類股頁的營收走勢都讀第一筆月份，沒寫死起點。
const SECTOR_REVENUE_MONTHS = 132
export const getSectorMonthlyRevenue = defineCachedFunction(
  (code: string): Promise<SectorMonthlyRevenue> =>
    businessFetch<SectorMonthlyRevenue>(`/industries/${code}/monthly-revenue-history`, { query: { limit: SECTOR_REVENUE_MONTHS } }),
  { name: 'hub-sector-monthly-revenue', getKey: code => code, ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// 國家發展委員會景氣指標的兩個去趨勢值（領先、同時），完整歷史（1982-01 起）。景氣時鐘頁與 /industries/cycle 共用。
// 放在 hub-data 而不是 macro-data：macro-data 載入時就要用這裡的 TTL 常數，反向引用會變成循環引用（2026-10-11 實測 500）。
// 不走 getMacroPage：那支只留頁面設定的 series 鍵，加鍵會讓景氣燈號頁多一條線。不用燈號分數：分數含股價指數，每年除息季會
// 機械性下滑（conductor 景氣對策信號文件 §2.2）——領先指標同樣含股價指數，景氣時鐘頁的注意事項有寫。
export const getBusinessCycleIndicators = defineCachedFunction(
  async (): Promise<BusinessCycleIndicatorPoint[]> => {
    const response = await businessFetch<{ entries: { yearMonth: string; leadingIndexDetrended: number | null; coincidentIndexDetrended: number | null }[] }>('/macro/business-cycle-indicator')
    return response.entries.map(entry => ({ period: entry.yearMonth, leading: entry.leadingIndexDetrended, coincident: entry.coincidentIndexDetrended }))
  },
  { name: 'hub-business-cycle-indicators', ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// 國家發展委員會景氣循環基準日期（業務中台 219abbc 轉發 analysis-ts，2026-10-18）。景氣時鐘頁的時段選單與循環表
export const getBusinessCycleReferenceDates = defineCachedFunction(
  async (): Promise<BusinessCycleReferenceCycle[]> => {
    const response = await businessFetch<{ entries: BusinessCycleReferenceCycle[] }>('/macro/business-cycle-reference-dates')
    return response.entries.map(({ cycleNo, troughStart, peak, troughEnd, expansionMonths, contractionMonths, totalMonths, supplementedFields }) =>
      ({ cycleNo, troughStart, peak, troughEnd, expansionMonths, contractionMonths, totalMonths, supplementedFields: supplementedFields ?? [] }))
  },
  { name: 'hub-business-cycle-reference-dates', ...swrCache(TTL_DAILY, TTL_STATIC) }
)

const previousMonth = (yearMonth: string, back: number): string => {
  const [year, month] = yearMonth.split('-').map(Number) as [number, number]
  const index = year * 12 + month - 1 - back
  return `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`
}

// 國發會認定的景氣收縮期，只留跟 [first, last] 重疊的。從高峰的下一個月算到谷底：官方的收縮月數就是這樣數的（第 15 次循環
// 2022-02～2023-04，15 個月）；還沒到谷底的 to 是 null。/industries/cycle 的熱度圖與類股頁的營收圖共用（2026-10-21）。
// 擴張期同一天加過又拿掉（使用者：「原來是這樣認定 那還是把 擴張期拿掉吧」）：收縮期以外的月份都是擴張期，標出來只是多一層字
export function contractionPeriods(cycles: BusinessCycleReferenceCycle[], first: string, last: string): BusinessCyclePeriod[] {
  return cycles.flatMap(cycle => (cycle.peak ? [{ from: previousMonth(cycle.peak, -1), to: cycle.troughEnd }] : []))
    .filter(period => period.from <= last && (period.to ?? last) >= first)
}

// 近三個月累計營收年增率（%）：三個月營收加總 ÷ 去年同三個月加總 − 1。單月年增率會被農曆年落在一月或二月拉成暴衝，
// 三個月累計把它攤平。缺任一個月就不算。上游每月用「兩年都有申報的同一批公司」，三個月的家數可能差一兩家，誤差可忽略。
// /industries/cycle 的熱度圖與類股頁的月營收圖（2026-10-21）共用這一份算法
export function rollingThreeMonthYoy(entries: SectorMonthlyRevenue['entries']): { yearMonth: string; value: number }[] {
  const byMonth = new Map(entries.map(entry => [entry.yearMonth, entry]))
  return entries.flatMap(entry => {
    const window = [0, 1, 2].map(back => byMonth.get(previousMonth(entry.yearMonth, back)))
    if (window.some(month => !month)) return []
    const revenue = window.reduce((sum, month) => sum + month!.currentMonthRevenue, 0)
    const lastYear = window.reduce((sum, month) => sum + month!.lastYearSameMonthRevenue, 0)
    return lastYear > 0 ? [{ yearMonth: entry.yearMonth, value: (revenue / lastYear - 1) * 100 }] : []
  })
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
// 母體標準差（這 N 個月就是要描述的全部，不是抽樣）
const populationStdev = (values: number[]) => {
  const m = mean(values)
  return Math.sqrt(mean(values.map(value => (value - m) ** 2)))
}
function pearson(xs: number[], ys: number[]): number | null {
  const mx = mean(xs)
  const my = mean(ys)
  let sxy = 0; let sxx = 0; let syy = 0
  xs.forEach((x, i) => { sxy += (x - mx) * (ys[i]! - my); sxx += (x - mx) ** 2; syy += (ys[i]! - my) ** 2 })
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null
}

// 少於兩年的重疊月份不給相關係數（新類股或資料剛開始的類股）
const MIN_CORRELATION_MONTHS = 24
const round2 = (value: number) => Math.round(value * 100) / 100

export const getSectorCycleSummary = defineCachedFunction(
  async (): Promise<SectorCycleSummary> => {
    // 基準日期讀不到只是少了收縮期的標示，不讓整頁失敗
    const [sectors, indicators, cycles] = await Promise.all([getSectors(), getBusinessCycleIndicators(), settle(getBusinessCycleReferenceDates())])
    // 對照序列：景氣同時指標（去趨勢）。期別當鍵的普通物件（快取是 JSON，不能放 Map）
    const coincident: Record<string, number> = Object.fromEntries(indicators.flatMap(point => (point.coincident === null ? [] : [[point.period, point.coincident]])))
    const rows: SectorCycleRow[] = []
    // 熱度圖一列一個類股：逐月的年增率先按類股收起來，月份軸等全部類股讀完才知道
    const seriesByCode = new Map<string, Map<string, number>>()
    // 4 個一批，不一次 34 個並發（類股月營收冷查詢 1～2 秒）；讀不到的類股就不列
    for (let i = 0; i < sectors.length; i += 4) {
      const batch = await Promise.all(sectors.slice(i, i + 4).map(sector => getSectorMonthlyRevenue(sector.code).then(revenue => ({ sector, revenue }), () => null)))
      for (const item of batch) {
        if (!item) continue
        const { sector, revenue } = item
        const yoy = rollingThreeMonthYoy(revenue.entries)
        if (!yoy.length) continue
        seriesByCode.set(sector.code, new Map(yoy.map(p => [p.yearMonth, Math.round(p.value * 10) / 10])))
        const paired = yoy.filter(point => point.yearMonth in coincident)
        const correlation = paired.length >= MIN_CORRELATION_MONTHS
          ? pearson(paired.map(point => point.value), paired.map(point => coincident[point.yearMonth]!))
          : null
        const sorted = [...yoy].sort((a, b) => a.value - b.value)
        const point = (p: { yearMonth: string; value: number }) => ({ yearMonth: p.yearMonth, value: round2(p.value) })
        rows.push({
          code: sector.code,
          name: sector.name,
          slug: sector.slug,
          companyCount: revenue.entries.at(-1)?.companyCount ?? 0,
          amplitude: round2(populationStdev(yoy.map(p => p.value))),
          correlation: correlation === null ? null : round2(correlation),
          months: correlation === null ? 0 : paired.length,
          lowest: point(sorted[0]!),
          highest: point(sorted.at(-1)!),
          yoy: []
        })
      }
    }
    const months = [...new Set([...seriesByCode.values()].flatMap(series => [...series.keys()]))].sort()
    for (const row of rows) row.yoy = months.map(month => seriesByCode.get(row.code)!.get(month) ?? null)
    const [first, last] = [months[0], months.at(-1)]
    return {
      sectors: rows,
      firstMonth: first ?? null,
      lastMonth: last ?? null,
      indicatorLastMonth: Object.keys(coincident).sort().at(-1) ?? null,
      months,
      coincident: months.map(month => (month in coincident ? round2(coincident[month]!) : null)),
      contractions: first && last ? contractionPeriods(cycles ?? [], first, last) : []
    }
  },
  { name: 'hub-sector-cycle-summary', ...swrCache(TTL_DAILY, TTL_STATIC) }
)

interface RankingResponse {
  field: string
  order: 'asc' | 'desc'
  columns: { field: string; metricName: string; fieldName: string; unit: string | null }[]
  results: ScreenerResultRow[]
}

const RANKING_LIMIT = 50

const SCREENER_PAGE_SIZE = 50
// 抓頁數的上限。derivedMinus 的頁面要把符合的全抓回來才排得對，而「符合的」目前是 442 家 ＝ 9 頁
// （實測 2026-10-01），所以 12 頁留了餘裕。超過就截斷並在註解裡說清楚代價：排序會少掉後面那些
// 頁裡可能更大的幅度。真的長到超過，要改的是上游給一個可排序的欄位，不是把這個數字往上加——
// 每一頁都是一次 screener 查詢（每頁約 0.9 秒）。
const SCREENER_MAX_PAGES = 12

// POST /screener — 需要先篩族群再排序的 /rank 頁面走這條（見 RANK_PAGES 的 `screener` 註解）。
// `GET /screener/ranking` 不吃 filter，所以那一支做不到。
async function runScreenerRanking(definition: RankPageDefinition): Promise<RankingPageData> {
  const spec = definition.screener!
  const body = {
    filters: spec.filters,
    columns: spec.columns,
    ...(spec.sortField ? { sortField: spec.sortField, order: definition.direction } : {}),
    pageSize: SCREENER_PAGE_SIZE
  }
  const first = await businessFetch<ScreenerRunResponse>('/screener', { method: 'POST', body: { ...body, page: 1 } })
  const results = [...first.results]
  // derivedMinus 的排序值算不出來在伺服器端，所以要全抓；sortField 的頁面第一頁就是答案。
  if (spec.derivedMinus) {
    const pages = Math.min(first.totalPages ?? 1, SCREENER_MAX_PAGES)
    for (let page = 2; page <= pages; page++) {
      const next = await businessFetch<ScreenerRunResponse>('/screener', { method: 'POST', body: { ...body, page } })
      results.push(...next.results)
    }
  }

  const valueField = spec.derivedMinus ? spec.derivedMinus[0] : definition.field
  const column = first.columns.find(item => item.field === valueField) ?? first.columns[0]
  const valueOf = (values: Record<string, ScreenerFieldValue | null>): number | null => {
    if (!spec.derivedMinus) return numericValue(values[definition.field]?.value)
    const minuend = numericValue(values[spec.derivedMinus[0]]?.value)
    const subtrahend = numericValue(values[spec.derivedMinus[1]]?.value)
    if (minuend === null || subtrahend === null) return null
    // 兩個運算元都只報到分（每股盈餘的精度），所以相減的**精確**答案也只到分——
    // 23.439999999999998 是二進位浮點的雜訊不是精度。四捨五入到分是還原正確值，不是修飾畫面：
    // 這個數字會進到答句與 meta description，而那兩處不經過畫面的格式化函式。
    return Math.round((minuend - subtrahend) * 100) / 100
  }

  const ordered = results
    .map(result => ({ result, value: valueOf(result.values) }))
    .filter((entry): entry is { result: typeof entry.result; value: number } => entry.value !== null)
  // sortField 的頁面上游已經排好，順序不要動（它排的是 null 以外的全市場，我們只看到第一頁）。
  if (spec.derivedMinus) ordered.sort((a, b) => (definition.direction === 'asc' ? a.value - b.value : b.value - a.value))

  const rows: RankingRow[] = ordered.slice(0, RANKING_LIMIT).map((entry, index) => ({
    rank: index + 1,
    symbol: entry.result.symbol,
    name: companyNameOf(entry.result),
    value: entry.value,
    knowledgeDate: entry.result.values[valueField]?.knowledgeDate ?? null
  }))

  return {
    direction: definition.direction,
    unit: spec.unit ?? column?.unit ?? null,
    rows,
    asOf: maxIsoDate(rows.map(row => row.knowledgeDate))
  }
}

// ETF 的排行（2026-10-21）：ETF 篩選同一支 POST /etf-screener，依一個欄位排序，去掉沒有值的取前 50。
// 基金月報的欄位用每一列帶的月報月份 yearMonth（數據中台 e8d5cab，2026-11-07 上 DEV；一次回應每列都是同一個月），集保戶數用集保自己的
// 月份 custodyYearMonth（2026-12-14，一樣每列同一個月；etfFieldMonth），其他欄位不寫日期。
// 基金類型的簡易篩選（同日，使用者：「總費用率 rank要給簡易篩選 因為債券明顯費用率比較低」；實測總費用率前 50 檔有 43 檔債券）：
// groups 是每一類自己的前 50 檔、名次從 1 起算，所以全部 ETF 都要拿（約 340 檔，上游每頁最多 200）。類型照上游 fundType（投信投顧公會
// 基金類型的第二層，analysis-ts 8dad5785、業務中台 6db5156，2026-10-21 上 DEV），跟 ETF 篩選的「基金類型」同一組。原本用 assetClass：
// 那是上市／上櫃的掛牌分類，上市的 9 檔債券 ETF 被歸在「國外成分證券」（使用者：「請業務中台提供真正的資產類型欄位」）；assetClass
// 上游 2026-11-04 移除
const ETF_PAGE_SIZE = 200
// 每份排行的選項順序都一樣，照上游型錄的列法；上游新增的類型排最後
const ETF_FUND_TYPE_ORDER = ['股票型', '債券型', '槓桿型／反向型', '平衡型', '不動產證券化／其他']

async function runEtfRanking(definition: RankPageDefinition): Promise<RankingPageData> {
  // companyName 沒有值：原本 ""，業務中台第 3 批起 null，名稱改用代號
  type EtfResult = EtfMonths & { symbol: string; companyName: string | null; values: Record<string, string | number | boolean | null> }
  const results: EtfResult[] = []
  for (let page = 1, totalPages = 1; page <= totalPages; page += 1) {
    const response = await businessFetch<{ totalPages: number; results: EtfResult[] }>('/etf-screener', {
      method: 'POST',
      body: { columns: [{ field: definition.field }, { field: 'fundType' }, ...(definition.dateField ? [{ field: definition.dateField }] : [])], ...(definition.etfFilters ? { filters: definition.etfFilters } : {}), sortField: definition.field, order: definition.direction, page, pageSize: ETF_PAGE_SIZE }
    })
    results.push(...response.results)
    totalPages = response.totalPages
  }
  const ranked = results
    .map(result => ({ result, value: numericValue(result.values[definition.field]) }))
    .filter((entry): entry is { result: EtfResult; value: number } => entry.value !== null)
  // 逐列日期只有給了 dateField 的排行才有（折溢價率的 tradeDate）；每月公布的數字用列上的月份（etfFieldMonth），寫在 asOf
  const dateOf = (result: EtfResult) => {
    const date = definition.dateField ? result.values[definition.dateField] : null
    return typeof date === 'string' ? date : null
  }
  const toRows = (entries: typeof ranked): RankingRow[] => entries.slice(0, RANKING_LIMIT)
    .map((entry, index) => ({ rank: index + 1, symbol: entry.result.symbol, name: entry.result.companyName || entry.result.symbol, value: entry.value, knowledgeDate: dateOf(entry.result) }))
  const rows = toRows(ranked)
  const typeOrder = (name: string) => (ETF_FUND_TYPE_ORDER.includes(name) ? ETF_FUND_TYPE_ORDER.indexOf(name) : ETF_FUND_TYPE_ORDER.length)
  const groups = [...new Set(ranked.map(entry => entry.result.values.fundType).filter((name): name is string => typeof name === 'string'))]
    .sort((a, b) => typeOrder(a) - typeOrder(b))
    .map(name => ({ name, rows: toRows(ranked.filter(entry => entry.result.values.fundType === name)) }))
  // 集保戶數月增率寫集保的月份（custodyYearMonth，2026-12-14）
  const reportMonth = definition.monthlyReport ? etfFieldMonth(definition.field, results[0]) : null
  // 全年數字（總費用率）是哪一年的：上游直接給 expenseRatioYear（數據中台 b7a196e，2026-11-04；原本在 expenseRatio{年} 裡找跟它
  // 一樣的那一年）。第一名沒有就不標，不猜
  // 直接打 /etfs/{代號}，不用 screener-data.ts 的 cachedEtf：那個檔案讀這裡的 TTL_STATIC，互相 import 時模組初始化順序會撞
  //（Cannot access 'TTL_STATIC' before initialization，2026-10-21 量到）；整份排行本來就快取，多一次呼叫一天一次
  const leader = definition.fullYear && rows[0] ? await businessFetch<{ values?: Record<string, unknown> }>(`/etfs/${rows[0].symbol}`) : null
  const leaderYear = leader?.values?.[`${definition.field}Year`]
  const valueYear = definition.fullYear && typeof leaderYear === 'number' ? leaderYear : null
  return {
    direction: definition.direction,
    unit: definition.unit ?? null,
    rows,
    groups,
    valueYear,
    asOf: reportMonth ?? maxIsoDate(rows.map(row => row.knowledgeDate))
  }
}

// 上游排好的清單（2026-11-24：定期定額戶數、券資比、成交量）：名次照上游的（券資比的融資門檻由上游先濾再排），資料日寫在 asOf
async function runMarketList(definition: RankPageDefinition): Promise<RankingPageData> {
  const spec = definition.marketList!
  type ListRow = Record<string, unknown> & { rank: number; symbol: string }
  const response = await businessFetch<Record<string, unknown>>(spec.path, { query: spec.query })
  const raw = (response[spec.rowsKey] as ListRow[] | undefined) ?? []
  // 每天排的清單寫交易日（上游只用兩個市場都有的最近一天排，數據中台 2026-12-23，整張同一天）；每月的寫在 asOf（月份）
  const date = typeof response[spec.dateKey] === 'string' ? response[spec.dateKey] as string : null
  const rows: RankingRow[] = raw
    .map(row => ({ row, value: numericValue(row[spec.valueKey]) }))
    .filter((entry): entry is { row: ListRow; value: number } => entry.value !== null)
    .slice(0, RANKING_LIMIT)
    .map(entry => ({ rank: entry.row.rank, symbol: entry.row.symbol, name: (entry.row[spec.nameKey] as string | null) || entry.row.symbol, value: entry.value, knowledgeDate: spec.dateKey === 'tradeDate' ? date : null }))
  return { direction: definition.direction, unit: definition.unit ?? null, rows, asOf: date }
}

// 市場清單只快取一小時（2026-12-23）：每天傍晚才換日，跟其他排行一起放 6 小時的話，換日之後看到的還是前一天
const cachedMarketList = defineCachedFunction(
  (slug: string) => runMarketList(findRankPage(slug)!),
  { name: 'hub-market-list', getKey: (slug: string) => slug, ...swrCache(HOUR, 6 * HOUR) }
)

export const getRanking = (slug: string): Promise<RankingPageData> => (findRankPage(slug)?.marketList ? cachedMarketList(slug) : cachedRanking(slug))

// GET /screener/ranking — the 50-row market-wide ordering behind one /rank/{slug} page.
const cachedRanking = defineCachedFunction(
  async (slug: string): Promise<RankingPageData> => {
    const definition = findRankPage(slug)
    if (!definition) throw new Error(`unknown rank page "${slug}"`)
    if (definition.universe === 'etf') return runEtfRanking(definition)
    if (definition.screener) return runScreenerRanking(definition)
    const floor = definition.growthBaseFloor
    const response = await businessFetch<RankingResponse>('/screener/ranking', {
      // `columns` 讓同一次呼叫多帶一個欄位（實測 2026-10-01 可用），所以基期門檻不需要第二次往返。
      query: { field: definition.field, order: definition.direction, limit: RANKING_LIMIT, ...(floor ? { columns: floor.valueField } : {}) }
    })
    const column = response.columns.find(item => item.field === definition.field) ?? response.columns[0]
    // 基期太小的列剔掉（見 RANK_PAGES 的 growthBaseFloor 註解）。**`limit` 上限是 50**（實測，送 120
    // 回 400），所以沒辦法多抓一些再篩到 50——篩完就是不足 50 列，那是誠實的結果而不是缺陷：
    // 「年增率最高的 50 檔，排除基期幾乎沒有營收的」本來就不保證有 50 檔。站台檢查對這一頁的要求是
    // 「前 50 名至少有 3 個不同的值」，不是 50 列。
    //
    // 算不出基期的列（任一欄缺值、或年增率剛好 −100% 讓分母為 0）一律保留：門檻的職責是剔除「已知
    // 基期太小」，不是剔除「不知道基期」——後者會讓一個缺欄位的上游問題靜靜地改變榜單內容。
    const kept = floor
      ? response.results.filter(result => {
          // 缺值保留（上面那段的規則）：null 當成 0 的話，沒有基期的列會被當成基期 0 剔掉
          const growth = numericValue(result.values[definition.field]?.value)
          const current = numericValue(result.values[floor.valueField]?.value)
          if (growth === null || current === null) return true
          const divisor = 1 + growth / 100
          if (divisor === 0) return true
          // **帶正負號比，不要用絕對值**（2026-10-01 修）。上游的年增率分母是 |基期|（型錄的
          // formulaLatex 寫得很明確），所以基期為負的公司年增率是**正的**——「虧損縮小」會被排進
          // 「成長最高」。原本寫 `Math.abs(...)`，於是本季 EPS −5、虧損縮小的公司推算基期是 −3.33，
          // 絕對值 3.33 過得了門檻而留在榜上。要求基期 > 0 就同時擋掉「虧損縮小」與「由虧轉盈」。
          //
          // 對營收沒有影響（基期為負只有退貨或會計調整那種罕見情況，實測 50 列全正），但對 EPS 是
          // 必要的，而這條門檻是共用的。
          return current / divisor >= floor.minBase
        })
      : response.results
    const rows: RankingRow[] = kept.map((result, index) => {
      const cell = result.values[definition.field] ?? null
      const value = numericValue(cell?.value)
      return { rank: index + 1, symbol: result.symbol, name: companyNameOf(result), value, knowledgeDate: cell?.knowledgeDate ?? null }
    })
    return {
      direction: definition.direction,
      unit: column?.unit ?? null,
      rows,
      asOf: maxIsoDate(rows.map(row => row.knowledgeDate))
    }
  },
  // 鍵帶欄位：排行換一支指標（2026-11-01 股價淨值比換即時版）就是新的鍵，不會再讀到舊指標排的那一份
  { name: 'hub-ranking', getKey: slug => `${slug}:${findRankPage(slug)?.field ?? ''}`, ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// GET /metrics — the whole catalog, passed through untyped: the app types it as MetricCatalog
// (useFilterSchema.ts) and the server never reads into it. 業務中台型錄的鍵在這裡換成篩選器用的那組（business-shapes.ts）
export const getMetricsCatalog = defineCachedFunction(
  async () => metricsCatalogFromBusiness(await businessFetch<{ categories: unknown[] }>('/metrics')),
  // -v2：2026-11-03 沒有單位改成 null，舊鍵裡還是「無單位」；-v3：2026-11-04 型錄多了四個是／否欄位（交易方法、注意股票、處置狀態、
  // 停止買賣狀態），舊鍵停在同步之前，網站讀得到的要等兩層快取各過一輪；-v4：2026-12-07 常用範圍換出處（五年加權 ROE 不再寫雷浩斯）、
  // F 分數多兩個選項（數據中台 f1137b55）；-v5：12-08 常用範圍的出處不寫本站回測（數據中台 1f213caf）
  // -v6：2026-12-09 只差年數的 21 支合成 6 支（數據中台 dbff04cd），新指標與 replacedBy 不等快取過期
  { name: 'hub-metrics-catalog-v6', ...swrCache(TTL_CATALOG, TTL_STATIC) }
)

// useFilterSchema 讀的精簡目錄（2026-10-16，/api/hub/filter-schema）。整份目錄序列化進頁面 payload 有 271 KB（個股頁 payload 的 92%），
// 帶它的頁面卻只讀到其中一部分：limitations／misreadings 這類長文字只有排行頁會畫，它讀自己那一支（getCatalogMetrics）。
// 白名單不是黑名單：上游之後加的欄位不會悄悄把每一頁撐大；值是 null 的鍵也不帶（devalue 每個物件的每個鍵都寫一次）。
// 這裡留的每個欄位都有呼叫端在讀，要用新的欄位先加進這張清單。同一份上游資料：上游一小時只抓一次
type LooseRecord = Record<string, unknown>
const pickKeys = (source: LooseRecord, keys: readonly string[]) =>
  Object.fromEntries(keys.filter(key => source[key] != null).map(key => [key, source[key]]))

// 分類底下的小標（2026-12-22，數據中台每支指標的 section）：順序寫在分類上一次，指標只帶名稱。每支各帶一份 { key, displayName, order }
// 的話，每一頁的 payload 都多兩百個物件
interface CatalogSection { key: string, displayName: string, order: number }
function catalogSections(metrics: LooseRecord[]): { sections?: string[] } {
  const sections = metrics.flatMap(metric => (metric.section as CatalogSection | null | undefined) ?? []).sort((a, b) => a.order - b.order)
  return sections.length ? { sections: [...new Set(sections.map(section => section.displayName))] } : {}
}

export const getFilterSchemaCatalog = defineCachedFunction(
  async () => {
    const catalog = await getMetricsCatalog()
    return {
      categories: (catalog.categories as LooseRecord[]).map(category => ({
        ...pickKeys(category, ['key', 'name', 'sort']),
        ...catalogSections(category.metrics as LooseRecord[]),
        metrics: (category.metrics as LooseRecord[]).map((metric) => {
          const section = (metric.section as CatalogSection | null | undefined)?.displayName
          return {
            ...(section ? { section } : {}),
            // 沒有計算依據的才寫（少數）：格子要知道這一支有沒有照型錄自動開的頁（autoMetricTimeframe）
            ...(metric.hasProvenance === false ? { hasProvenance: false } : {}),
            // 長文字不帶（2026-11-13，PageSpeed 第二階段）：英文名、搜尋別名、說明、參考網址、期別的說明與別名占這份的 70 KB，每一頁的
            // payload 都有，卻只有挑指標的面板（打開時）和幾頁的定義段在讀——它們改讀 getMetricTexts（/api/hub/metric-texts）
            ...pickKeys(metric, ['key', 'name', 'nameSuffix', 'unit', 'sort', 'sources', 'kind', 'options']),
            // 設定範圍的常用範圍（2026-11-24，數據中台 7f8792e）。空陣列不帶（ScreenerConditionPanel 當沒有）；出處與補充（source、note）
            // 2026-12-09 起不顯示，留在上游的型錄，不帶：44 KB，占這份的兩成（2026-12-15）
            ...((metric.rangePresets as LooseRecord[] | undefined)?.length
              ? { rangePresets: (metric.rangePresets as LooseRecord[]).map(({ label, min, max, timeframes }) => ({ label, min, max, timeframes })) }
              : {}),
            fields: (metric.fields as LooseRecord[]).map(field => pickKeys(field, ['key', 'name', 'period', 'unit', 'sort']))
          }
        })
      }))
    }
  },
  // -v2：同上（沒有單位改成 null，精簡版不帶這個鍵）；-v3：最新財報季別的選項多了 fiscalYear／fiscalQuarter（2026-11-04），舊快取沒有；
  // -v4：同日跟著 hub-metrics-catalog-v3 換（v3 是從還沒有是／否欄位的目錄建的）；-v5：2026-11-13 長文字移到 getMetricTexts；
  // -v6：2026-11-27 徽章門檻多帶 warning.description；-v8：2026-12-07 跟著 hub-metrics-catalog-v4 換（常用範圍的新出處與 F 分數的選項）；
  // -v9：同日常用範圍的出處拿掉本站回測（網站暫時處理）；-v10：12-08 數據中台改好上游（1f213caf），暫時處理刪掉，跟著 hub-metrics-catalog-v5 換
  // -v11：2026-12-09 多帶 replacedBy（只差年數的 21 支合成 6 支，挑選器藏舊的；12-10 舊的 21 支與 replacedBy 都從型錄拿掉，不再帶）
  // -v12：2026-12-22 多帶分類的小標（sections 與每支的 section）；-v13：同日多帶 hasProvenance: false；
  // -v14 同日有幾個小時不帶個股輪廓的整體，-v15 放回來
  { name: 'hub-filter-schema-v15', ...swrCache(TTL_CATALOG, TTL_STATIC) }
)

// 精簡目錄拿掉的長文字，以指標代號為鍵（2026-11-13，/api/hub/metric-texts）：挑指標的面板在頁面閒下來時抓整份（搜尋英文名、別名，
// 顯示期別說明）；伺服器要畫定義段、參考連結的頁只抓它那一支（?key=），payload 只多那一支的字
export const getMetricTexts = defineCachedFunction(
  async (): Promise<Record<string, LooseRecord>> => {
    const catalog = await getMetricsCatalog()
    const texts: Record<string, LooseRecord> = {}
    for (const category of catalog.categories as LooseRecord[]) {
      for (const metric of category.metrics as LooseRecord[]) {
        const fields = Object.fromEntries((metric.fields as LooseRecord[]).flatMap((field) => {
          const text = pickKeys(field, ['description', 'aliases'])
          return Object.keys(text).length ? [[field.key as string, text]] : []
        }))
        const auto = autoMetricTimeframe({ key: metric.key as string, timeframes: (metric.fields as LooseRecord[]).map(field => field.period as string), provenance: metric.hasProvenance !== false })
        texts[metric.key as string] = {
          ...pickKeys(metric, ['nameEn', 'searchAliases', 'description', 'referenceUrl']),
          ...(Object.keys(fields).length ? { fields } : {}),
          // 篩選與個股輪廓上顯示的名稱（後綴在前）：指標總覽與「加入指標」照它搜得到那一支的頁
          name: [metric.nameSuffix, metric.name].filter(Boolean).join(' '),
          // 照型錄自動開頁的（不在指標總覽的目錄裡）
          ...(auto ? { autoPage: true } : {})
        }
      }
    }
    return texts
  },
  // -v2：2026-12-09 跟著 hub-metrics-catalog-v6 換（合成的 6 支要有說明與別名）
  // -v3：2026-12-22 多帶 autoPage；-v4：2026-12-24 每一支都帶 name
  { name: 'hub-metric-texts-v4', ...swrCache(TTL_CATALOG, TTL_STATIC) }
)

// 每支指標有哪些期別、有沒有計算依據（2026-12-20 只有單季那一半，12-22 補齊）：指標頁先看這份再讀，沒有的不打（上游回 400，管理站記成一筆
// 降級）。整份型錄 530 KB，每開一頁讀一次太重，另存這份小的；跟型錄同一個節奏更新（上游一小時抓一次）
export const getMetricSupport = defineCachedFunction(
  async (): Promise<Record<string, { timeframes: string[], provenance: boolean, name: string, unit: string | null, options?: { label: string, value: string | number }[] }>> => Object.fromEntries(
    ((await getMetricsCatalog()).categories as { metrics: { key: string, name: string, nameSuffix?: string | null, unit?: string | null, options?: { label: string, value: string | number }[] | null, hasProvenance?: boolean, fields: { period: string }[] }[] }[])
      .flatMap(category => category.metrics)
      .map(metric => [metric.key, {
        timeframes: metric.fields.map(field => field.period),
        provenance: metric.hasProvenance !== false,
        name: [metric.nameSuffix, metric.name].filter(Boolean).join(' '),
        unit: metric.unit ?? null,
        ...(metric.options?.length ? { options: metric.options } : {})
      }])
  ),
  // -v2：2026-12-25 多帶名稱、單位、選項（個股頁「數字怎麼算出來的」）
  { name: 'hub-metric-support-v2', ...swrCache(TTL_CATALOG, TTL_STATIC) }
)

// 型錄裡的幾支，含限制與常見誤讀（精簡版沒有）：/api/hub/metrics?codes=，排行頁與文章的圖表用。只回要的那幾支：原本回整份，
// 每一個排行頁為了一支的說明，payload 裡帶著 530 KB 的型錄（2026-12-15）
export async function getCatalogMetrics(codes: string[]) {
  const catalog = await getMetricsCatalog()
  return (catalog.categories as { metrics: LooseRecord[] }[])
    .flatMap(category => category.metrics)
    .filter(metric => codes.includes(metric.key as string))
    .map(metric => pickKeys(metric, ['key', 'name', 'nameSuffix', 'nameEn', 'unit', 'sources', 'description', 'limitations', 'misreadings']))
}

// GET /screener/templates（public）：代稱、哪幾組與「不帶數字」照 officialTemplates（shared/utils/hub-slugs.ts）
export const getScreenerTemplates = defineCachedFunction(
  async (): Promise<ScreenerTemplateSummary[]> => {
    const response = await businessFetch<{ templates: ScreenerTemplateSummary[] }>('/screener/templates')
    // 列舉值：業務中台 2026-11-24 起輸出小寫（詞彙統一），網站裡一律用大寫（佈景的 cookie、比對都是大寫），在這裡換；送出照舊大寫，上游兩種都收（status；瀏覽器那份在 useScreenerTemplates）
    return officialTemplates(response.templates.map(template => ({ ...template, status: template.status.toUpperCase() as ScreenerTemplateSummary['status'] })))
  },
  { name: 'hub-screener-templates-v2', ...swrCache(TTL_CATALOG, TTL_STATIC) }
)

// /industries 的類股股利統計（2026-09-30）。一次呼叫、34 個類股，不需要扇出。
export const getSectorDividendSummary = defineCachedFunction(
  async (): Promise<SectorDividendSummaryPageData> =>
    businessFetch<SectorDividendSummaryPageData>('/industries/sector-dividend-summary'),
  // -v2：2026-11-04 多了持股股利成長率與成本殖利率，舊鍵裡沒有，頁面讀 .count 會 500；-v3：2026-11-10 多了盈餘發放率，舊鍵要等一天才看得到
  { name: 'hub-sector-dividend-summary-v3', ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// ---- 除權息月覽（/calendar/months，2026-10-21）----

interface ExDividendCalendarEntry {
  symbol: string
  companyName: string | null
  type: string | null
  status: 'announced' | 'realized'
  exDate: string
  exType: ExDividendRow['exType']
  cashDividend: number | null
  distributionPerUnit: number | null
  stockDividendRatio: number | null
  paymentDate: string | null
}

// 上游的分類，除權息月覽與首頁的家數共用：特別股含已收回的；預告列裡不在 GET /securities 的（01007T 受益證券）是 null
const EX_DIVIDEND_KINDS: ExDividendKind[] = ['common', 'preferred', 'etf']
const kindOf = (type: string | null | undefined): ExDividendKind | null => EX_DIVIDEND_KINDS.find(kind => kind === type) ?? null

// 一個月的全市場除權息（業務中台轉發 analysis-ts GET /stocks/ex-dividend-calendar；realized 是公開資訊觀測站的分派公告，announced 是證交所、
// 櫃買中心的預告）。依除權息日、代號排序
export const getExDividendMonth = defineCachedFunction(
  async (month: string): Promise<ExDividendRow[]> => {
    const response = await businessFetch<{ entries: ExDividendCalendarEntry[] }>('/stocks/ex-dividend-calendar', { query: { yearMonth: month } })
    // 除息日／除權日合成站內的 exDate＋exType（business-shapes.ts）；純現增不列（2026-11-25，快取名 v2 讓舊的現增列馬上消失）
    return response.entries
      .flatMap(withExType)
      .map(entry => ({
        exDate: entry.exDate,
        symbol: entry.symbol,
        name: entry.companyName ?? entry.symbol,
        kind: kindOf(entry.type),
        exType: entry.exType,
        cash: entry.distributionPerUnit ?? entry.cashDividend,
        stockPerShare: entry.stockDividendRatio,
        paymentDate: entry.paymentDate,
        announced: entry.status === 'announced'
      }))
      .sort((a, b) => a.exDate.localeCompare(b.exDate) || a.symbol.localeCompare(b.symbol))
  },
  { name: 'hub-ex-dividend-month-v2', getKey: (month: string) => month, ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// 每個月有幾檔除權息（業務中台 00329e4 轉發數據中台（當時是 analysis-ts）的 GET /stocks/ex-dividend-calendar/monthly-counts，跟行事曆同一批列、同一個分類；
// 兩端都含，最多 24 個月）。unclassified ＝ type 是 null
const getExDividendMonthlyCounts = defineCachedFunction(
  async (from: string, to: string) =>
    (await businessFetch<{ months: { yearMonth: string; common: number; preferred: number; etf: number; unclassified: number }[] }>('/stocks/ex-dividend-calendar/monthly-counts', { query: { from, to } })).months,
  { name: 'hub-ex-dividend-monthly-counts', getKey: (from: string, to: string) => `${from}:${to}`, ...swrCache(TTL_DAILY, TTL_STATIC) }
)

// 今年 12 個月各有幾檔除權息。還沒到的月份（current 之後）整個月用去年同月試算（使用者：「今年日期未到的才用去年模擬試算」）；這個月用今年的實際資料，
// 含已公告、還沒除息的。一次讀去年 1 月到今年 12 月
export async function getExDividendMonthCells(current: string): Promise<ExDividendMonthCell[]> {
  const year = Number(current.slice(0, 4))
  const byMonth = new Map((await getExDividendMonthlyCounts(`${year - 1}-01`, `${year}-12`)).map(entry => [entry.yearMonth, entry]))
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`
    const estimated = month > current
    const source = estimated ? `${year - 1}${month.slice(4)}` : month
    const { common = 0, preferred = 0, etf = 0, unclassified = 0 } = byMonth.get(source) ?? {}
    return { month, source, estimated, counts: { all: common + preferred + etf + unclassified, common, preferred, etf } }
  })
}

// 普通股、ETF、特別股各幾檔（首頁的資料涵蓋，2026-11-02）：GET /securities 一次 1,000 筆翻完，跟瀏覽器搜尋（useCompanyIndex）同一份名單
export const getSecurityCounts = defineCachedFunction(
  async (): Promise<Record<ExDividendKind, number>> => {
    const counts: Record<ExDividendKind, number> = { common: 0, preferred: 0, etf: 0 }
    let offset = 0
    let total = Infinity
    while (offset < total) {
      const response = await businessFetch<{ count: number; entries: { type: string }[] }>('/securities', { query: { limit: STOCKS_PAGE_LIMIT, offset } })
      total = response.count
      if (!response.entries.length) break
      for (const entry of response.entries) {
        const kind = kindOf(entry.type)
        if (kind) counts[kind]++
      }
      offset += response.entries.length
    }
    return counts
  },
  // -v2（2026-11-16）：推上去之前，舊程式可能已經把小寫的類別數成 0 存進快取
  { name: 'hub-security-counts-v2', ...swrCache(TTL_DAILY, TTL_STATIC) }
)
