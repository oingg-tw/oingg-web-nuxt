export interface CompanyIndexEntry {
  code: string
  name: string
  // Which page a match should navigate to (see useStockSearch.ts's goToStock) — a common stock
  // resolves to /stock/{code}, but ETF/preferred-stock symbols don't have a real detail page
  // under that route at all (GET /companies/profile 404s for both, confirmed live with
  // analysis-ts) and would 404/render nonsense there. Both route to their own per-symbol pages
  // under /preferred/{code}（2026-10-18）and /etf/{code}（2026-10-18）.
  kind: 'common' | 'preferred' | 'etf'
  // 已經離開市場的公司（useDepartedCompanies）：搜尋那一列名稱後面的標籤，「2018 年下市」
  left?: string
}

interface SecuritiesResponse {
  count: number
  limit: number
  offset: number
  entries: { symbol: string; companyName: string | null; type: string }[]
}

// 只有這三種有自己的頁面，上游多出來的種類不列
const KINDS: CompanyIndexEntry['kind'][] = ['common', 'preferred', 'etf']

// 搜尋列的全市場代號／名稱索引（2026-09-11，「searchbar有些證券代碼找不到」：之前只對一份約 20 檔的寫死清單比對）。這裡只回答
//「這個代號／名稱存不存在、對到哪裡」。
//
// 2026-10-16 起只打 GET /securities：普通股、特別股、ETF 合併的目錄（含興櫃），每筆只有 symbol／name／type。原本湊三個來源——
// /stocks 三頁、/stocks/preferred-stocks、POST /etf-screener 兩頁——共 6 個請求、原始約 416 KB，搜尋只用得到代號與名稱（使用者：
//「如果改成該api可以自選欄位抓呢?」，業務中台 d299743 回覆這支早就有）。本機實測原始 146 KB、經 Nitro 壓縮 24 KB。
// 每頁 5000，一個請求拿完（業務中台 DEV 1bc349b／analysis-ts dec67ab 起，2026-10-16 本機與 DEV 都是 2,726 筆）；存託憑證也在上游排除了
//（使用者：「有10檔無台灣財報的存託憑證 可以跟上游說排除掉嗎?」）。迴圈留著：哪天超過 5000 筆照樣分頁拿完
const PAGE_LIMIT = 5000

export function useCompanyIndex() {
  async function fetchSecurities(): Promise<CompanyIndexEntry[]> {
    const entries: CompanyIndexEntry[] = []
    let offset = 0
    let total = Infinity
    while (offset < total) {
      const response = await apiFetch<SecuritiesResponse>('/securities', { baseURL: BUSINESS_CACHED_BASE, query: { limit: PAGE_LIMIT, offset } })
      total = response.count
      if (!response.entries.length) break
      for (const entry of response.entries) {
        const kind = KINDS.find(known => known === entry.type)
        if (!kind) continue
        // name 型別上可能是 null（本機 0 筆）。用代號頂上：搜尋會對 name 呼叫 toLowerCase()，一筆 null 就讓整個搜尋壞掉
        entries.push({ code: entry.symbol, name: entry.companyName ?? entry.symbol, kind })
      }
      offset += response.entries.length
    }
    return entries
  }

  const result = useAsyncData<CompanyIndexEntry[]>(
    'company-index',
    fetchSecurities,
    // Whole-market list, effectively static within a session — same "fetch once, reuse
    // everywhere" treatment useFilterSchema.ts's own getCachedData gives the filter catalog.
    //
    // Client-only (server: false + lazy, the dashboard's own lazy-fetch pattern) since 2026-09-19:
    // every consumer is a client-side interaction — the search bar (useStockSearch), the watchlist
    // name lookups and the holdings pages. (useStocks only reads it through useNuxtData since
    // 2026-10-16, without triggering a download: app.vue calls it on every page.) Fetching it during SSR cost ~6 upstream requests per page render AND
    // serialized the whole ~3,000-entry index into every page's payload; nothing a crawler reads
    // ever came from it.
    //
    // dedupe 'defer'：同一頁好幾個元件同時叫（兩份頁首的搜尋、摘要卡…），預設的 'cancel' 會讓後來的取消進行中的那次再重抓，
    // DEV 的 Lighthouse 量到全目錄下載兩次（每頁約 400 KiB，2026-10-16）；defer 讓大家等同一次
    { server: false, lazy: true, dedupe: 'defer', default: () => [], getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key] }
  )
  watchLoadFailure('company-index', () => result.error.value, () => result.refresh(), { scope: 'section' })
  return result
}

// 已經離開市場的公司（2026-12-23，使用者：「希望可以搜到已經停止上市櫃等等的公司 才可以看歷史資料」）：下市、下櫃、終止興櫃買賣，而且有財報或股價
// 歷史的。跟上面那份分開：觀察清單的匯入與加入、持股表單、課程的換公司都讀上面那份，那些地方選了下市的只會被業務中台退回。只給「去看那一檔」的搜尋框
// （useStockSearch 的 history）。讀不到就只是少了這些公司，搜尋照常，不跳載入失敗
const LEFT_VERBS: Record<string, string> = { sii: '下市', otc: '下櫃', rotc: '終止興櫃' }
// 名稱可能是 null（2013～2014 年初離開的幾家，來源沒有簡稱），寫代號。
// type 跟 /securities 同一欄（2026-12-24，數據中台要把下市的 ETF 也放進來，讀者先行）：沒有這欄的都是公司。ETF 的下市日可能是 null（兩所沒有公布）
type DepartedSecurity = { symbol: string; companyName: string | null; market: string; delistingDate: string | null; type?: string }
async function fetchDeparted(): Promise<DepartedSecurity[]> {
  return (await apiFetch<{ companies: DepartedSecurity[] }>('/stocks/delisted', { baseURL: BUSINESS_CACHED_BASE })).companies
}
// 個股頁（/stock/{code}）只認公司
export async function fetchDepartedCompanies(): Promise<DepartedSecurity[]> {
  return (await fetchDeparted()).filter(entry => (entry.type ?? 'common') === 'common')
}
export function useDepartedCompanies() {
  return useAsyncData<CompanyIndexEntry[]>(
    'departed-companies',
    async () => {
      try {
        // ETF 也列（2026-12-24，使用者同意「開放已下市 ETF 的搜尋和歷史頁」）：名單上的每一檔 /etf/{code} 都打得開
        return (await fetchDeparted()).map((entry) => {
          const verb = LEFT_VERBS[entry.market] ?? '下市'
          return { code: entry.symbol, name: entry.companyName ?? entry.symbol, kind: entry.type === 'etf' ? 'etf' : 'common', left: entry.delistingDate ? `${entry.delistingDate.slice(0, 4)} 年${verb}` : `已${verb}` }
        })
      } catch (error) {
        devWarn('departed-companies', 'GET /stocks/delisted unavailable', error)
        return []
      }
    },
    { server: false, lazy: true, dedupe: 'defer', default: () => [], getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key] }
  )
}

// 公司目錄讀完了沒（讀不到也算）。目錄在瀏覽器才抓，重新整理時比持股資料晚到：要等名稱才知道長度的一行字（「未計入」列的公司），骨架要留到這時候，
// 不然先畫只有代號的短句，名稱一到又變長，把下面推下去（2026-11-07，DEV /holdings 手機 0.0100）。觀察清單的分段也要等它才知道每檔是哪一類
export function useCompanyNamesReady() {
  const { data, status } = useCompanyIndex()
  // 有資料就算好，不只看 status：晚掛載的元件（延後 hydration 的頁首搜尋）再叫一次時 status 會回到 pending 一下，只看它的話畫面會退回骨架再回來
  return computed(() => data.value.length > 0 || status.value === 'success' || status.value === 'error')
}

// 持股頁與觀察清單的「代號 → 公司」對照（2026-10-17：5 頁原本各自從目錄建一份；觀察清單 2026-12-24 起也用，原本下市的只剩代號）。目錄查不到的
// 代號先看離開市場的名單，再逐檔打 GET /stocks/{code}/profile 補簡稱，後者是業務中台的建議（已下市的也查得到）。查不到的情況有兩種：
// - 已下市：ETF 只有名單上有（它沒有 profile）。
// - 轉上市的空窗：從轉板當天到隔天 07:50 證交所名單更新，上市、上櫃兩邊的目錄都查不到這家公司。8908 欣雄 2026-10-16 轉上市時發現，
//   上游說每次轉上市都會這樣。
// 本機實測，當時目錄缺的 7 檔 profile 都有簡稱。
// 每檔在一個 session 裡只問一次，問不到的也不重試，就照舊只顯示代號。profile 補來的都當普通股：只有普通股有（ETF／特別股是 404）。
export function useCompanyLookup(codes: () => string[]) {
  const { data, status } = useCompanyIndex()
  const found = useState<Record<string, CompanyIndexEntry | null>>('company-lookup-found', () => ({}))
  watch([codes, status], async ([list, state]) => {
    // 目錄還沒讀到（讀取中或失敗）時不補，否則每一檔都會被當成缺的
    if (state !== 'success') return
    const known = new Set(data.value.map(entry => entry.code))
    const missing = list.filter(code => !known.has(code) && !(code in found.value))
    if (!missing.length) return
    for (const code of missing) found.value[code] = null
    const departed = new Map((await fetchDeparted().catch(() => [])).map(entry => [entry.symbol, entry]))
    for (const code of missing) {
      const left = departed.get(code)
      if (left?.companyName) {
        found.value[code] = { code, name: left.companyName, kind: left.type === 'etf' ? 'etf' : 'common' }
        continue
      }
      apiFetch<{ companyName: string | null }>(`/stocks/${code}/profile`, { baseURL: BUSINESS_CACHED_BASE })
        .then((profile) => { if (profile.companyName) found.value[code] = { code, name: profile.companyName, kind: 'common' } })
        .catch(() => {})
    }
  }, { immediate: true })
  return computed(() => {
    const byCode = new Map(data.value.map(entry => [entry.code, entry]))
    for (const entry of Object.values(found.value)) if (entry && !byCode.has(entry.code)) byCode.set(entry.code, entry)
    return byCode
  })
}
